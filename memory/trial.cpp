#include <algorithm>
#include <chrono>
#include <cmath>
#include <fcntl.h>
#include <fstream>
#include <iostream>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/stat.h>
#include <unistd.h>
#include <vector>

using Clock = std::chrono::steady_clock;
using std::string;
constexpr size_t MiB = 1024 * 1024;
const size_t page = sysconf(_SC_PAGESIZE);
const std::map<string, string> prediction{
    {"detect", "face"}, {"face", "speech"}, {"speech", "language"},
    {"language", "tts"}, {"tts", "detect"}, {"pose", "tts"}
};

double milliseconds(Clock::time_point start) {
    return std::chrono::duration<double, std::milli>(Clock::now() - start).count();
}

struct Mapping {
    unsigned char* data;
    size_t bytes;
    size_t lastUse;
    bool prefetched;
};

struct WorkingSet {
    std::map<string, Mapping> models;
    std::set<string> keep;
    size_t limit, mapped = 0, peak = 0, tick = 0;
    int issued = 0, used = 0, hintErrors = 0;
    unsigned long checksum = 0;

    explicit WorkingSet(size_t budget) : limit(budget) {}

    void release(const string& name) {
        auto model = models.at(name);
        if (munmap(model.data, model.bytes)) throw std::runtime_error("munmap failed");
        mapped -= model.bytes;
        models.erase(name);
    }

    void shrink() {
        for (auto it = models.begin(); it != models.end();) {
            auto name = (it++)->first;
            if (!keep.count(name)) release(name);
        }
    }
    void clear() {
        while (!models.empty()) release(models.begin()->first);
    }

    void load(const string& name, bool prefetch) {
        if (!prediction.count(name)) throw std::runtime_error("Invalid model");
        if (!models.count(name)) {
            int fd = open(name.c_str(), O_RDONLY);
            struct stat info{};
            if (fd < 0) throw std::runtime_error("Missing model file");
            if (fstat(fd, &info) || info.st_size <= 0 || static_cast<size_t>(info.st_size) > limit) {
                close(fd);
                throw std::runtime_error(info.st_size > 0 ? "Mapping exceeds budget" : "Missing model file");
            }
            size_t bytes = info.st_size;
            while (mapped + bytes > limit) {
                auto victim = std::min_element(models.begin(), models.end(), [this](auto& a, auto& b) {
                    bool keepA = keep.count(a.first), keepB = keep.count(b.first);
                    return keepA != keepB ? keepB : a.second.lastUse < b.second.lastUse;
                });
                release(victim->first);
            }
            void* data = mmap(nullptr, bytes, PROT_READ, MAP_PRIVATE, fd, 0);
            close(fd);
            if (data == MAP_FAILED) throw std::runtime_error("mmap failed");
            models.emplace(name, Mapping{static_cast<unsigned char*>(data), bytes, 0, prefetch});
            mapped += bytes;
            peak = std::max(peak, mapped);
        }
        auto& model = models.at(name);
        if (prefetch) {
            ++issued;
            if (madvise(model.data, model.bytes, MADV_WILLNEED)) ++hintErrors;
        } else if (model.prefetched) {
            ++used;
            model.prefetched = false;
        }
        model.lastUse = ++tick;
        for (size_t offset = 0; offset < model.bytes; offset += page)
            checksum += model.data[offset];
    }
};

struct Samples {
    long rss = 0, pss = 0;
    size_t cached = 0;

    void record(const WorkingSet& cache) {
        std::ifstream rollup("/proc/self/smaps_rollup");
        if (!rollup) throw std::runtime_error("smaps_rollup unavailable");
        string line, key;
        long value;
        while (std::getline(rollup, line)) {
            std::istringstream input(line);
            if (!(input >> key >> value)) continue;
            if (key == "Rss:") rss = std::max(rss, value);
            if (key == "Pss:") pss = std::max(pss, value);
        }
        size_t total = 0;
        for (const auto& entry : cache.models) {
            auto m = entry.second;
            std::vector<unsigned char> flags((m.bytes + page - 1) / page);
            if (mincore(m.data, m.bytes, flags.data())) throw std::runtime_error("mincore failed");
            for (auto flag : flags) total += (flag & 1) * page;
        }
        cached = std::max(cached, total);
    }
};

int main(int argc, char** argv) try {
    if (argc != 4) return 2;
    string policy = argv[1];
    WorkingSet cache(std::stoul(argv[2]) * MiB);
    bool sample = string(argv[3]) == "sample";
    std::vector<string> trace, scenes;
    string scene = "unknown";
    for (string token; std::cin >> token;) {
        if (token[0] == '@') {
            scene = token.substr(1);
            continue;
        }
        trace.push_back(token);
        scenes.push_back(scene);
    }
    bool adaptive = policy == "adaptive";
    std::map<string, std::map<string, int>> learned;
    std::map<string, std::set<string>> residents;
    auto predict = [&](size_t i) {
        auto found = learned.find(scenes[i] + '/' + trace[i]);
        if (!adaptive || found == learned.end()) return prediction.at(trace[i]);
        return std::max_element(found->second.begin(), found->second.end(), [](auto& a, auto& b) {
            return a.second < b.second;
        })->first;
    };
    double mappedSum = 0;
    if (trace.empty()) return 2;
    Samples samples;
    std::vector<double> latency;
    latency.reserve(trace.size());
    int hits = 0, predictions = 0, correct = 0;
    double prefetchMs = 0;
    rusage before{}, after{};
    getrusage(RUSAGE_SELF, &before);
    const auto start = Clock::now();
    for (size_t i = 0; i < trace.size(); ++i) {
        const auto& name = trace[i];
        if (adaptive) {
            if (i) ++learned[scenes[i - 1] + '/' + trace[i - 1]][name];
            if (!i || scenes[i] != scenes[i - 1]) {
                cache.keep = residents[scenes[i]];
                if (scenes[i] == "ready") cache.shrink();
            }
            residents[scenes[i]].insert(name);
            cache.keep.insert(name);
        }
        auto request = Clock::now();
        hits += cache.models.count(name);
        cache.load(name, false);
        latency.push_back(milliseconds(request));
        if (sample) samples.record(cache);
        if (policy == "on_demand") cache.release(name);
        if ((policy == "context" || adaptive) && i + 1 < trace.size()) {
            const auto next = predict(i);
            if (adaptive) cache.keep.insert(next);
            ++predictions;
            correct += next == trace[i + 1];
            if (!cache.models.count(next)) {
                auto prefetch = Clock::now();
                cache.load(next, true);
                prefetchMs += milliseconds(prefetch);
                if (sample) samples.record(cache);
            }
        }
        mappedSum += cache.mapped;
    }
    cache.clear();
    double totalMs = milliseconds(start);
    getrusage(RUSAGE_SELF, &after);
    std::sort(latency.begin(), latency.end());
    if (sample) {
        std::cout << samples.rss << ',' << samples.pss << ',' << samples.cached / 1024;
    } else {
        std::cout << trace.size() << ',' << totalMs << ',' << latency[std::ceil(.99 * latency.size()) - 1]
                  << ',' << prefetchMs << ',' << cache.peak / MiB << ',' << mappedSum / trace.size() / MiB << ',' << hits
                  << ',' << after.ru_minflt - before.ru_minflt << ',' << after.ru_majflt - before.ru_majflt
                  << ',' << predictions << ',' << correct << ',' << cache.issued
                  << ',' << cache.issued - cache.used << ',' << cache.hintErrors;
    }
    std::cout << ',' << cache.checksum << '\n';
} catch (const std::exception& error) {
    std::cerr << error.what() << '\n';
    return 1;
}
