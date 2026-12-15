#!/usr/bin/env python3
"""Synthetic model-residency benchmark, not a physical robot experiment."""
import argparse, mmap, os, tempfile, time, resource, csv, random, statistics
SIZES={'detect':8,'face':24,'speech':48,'language':64,'tts':16,'pose':32}
NEXT={'detect':'face','face':'speech','speech':'language','language':'tts','tts':'detect','pose':'tts'}
def run(policy, files, trace, budget):
    resident={}; elapsed=[]; peak=0; faults=0; hits=0
    def load(name):
        nonlocal peak
        if name in resident:
            resident[name][1]=time.monotonic();return
        while resident and sum(SIZES[k] for k in resident)+SIZES[name]>budget:
            victim=min(resident,key=lambda k:resident[k][1]);resident.pop(victim)[0].close()
        with open(files[name],'rb') as f: m=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
        # Touch every page to materialize mappings; OS may still reclaim pages.
        checksum=sum(m[i] for i in range(0,len(m),mmap.PAGESIZE))
        resident[name]=[m,time.monotonic()];peak=max(peak,sum(SIZES[k] for k in resident))
    for name in trace:
        before=resource.getrusage(resource.RUSAGE_SELF);start=time.perf_counter_ns();hits+=name in resident;load(name)
        m=resident[name][0];checksum=sum(m[i] for i in range(0,len(m),mmap.PAGESIZE));elapsed.append((time.perf_counter_ns()-start)/1e6)
        after=resource.getrusage(resource.RUSAGE_SELF);faults+=after.ru_minflt-before.ru_minflt+after.ru_majflt-before.ru_majflt
        if policy=='on_demand': resident.pop(name)[0].close()
        if policy=='context' and NEXT[name]!=name and SIZES[name]+SIZES[NEXT[name]]<=budget: load(NEXT[name])
    for m,_ in resident.values():m.close()
    return [policy,round(statistics.mean(elapsed),4),round(sorted(elapsed)[max(0,int(.99*len(elapsed)+.999)-1)],4),peak,faults,hits, len(trace)]
def main():
    p=argparse.ArgumentParser();p.add_argument('--budget',type=int,default=112);p.add_argument('--cycles',type=int,default=20);p.add_argument('--output',default='results.csv');a=p.parse_args();assert a.budget>=max(SIZES.values()) and a.cycles>0
    rng=random.Random(42);trace=[]
    for _ in range(a.cycles):trace.extend(['detect','face','speech','language','tts'] if rng.random()<.75 else ['detect','face','pose','tts'])
    with tempfile.TemporaryDirectory() as d:
        files={}
        for name,size in SIZES.items():
            path=os.path.join(d,name);files[name]=path
            with open(path,'wb') as f:
                for _ in range(size):f.write(os.urandom(1024*1024))
        with open(a.output,'w',newline='') as f:
            w=csv.writer(f);w.writerow(['policy','mean_request_ms','p99_request_ms','peak_mapped_MiB','request_page_faults','mapping_hits','requests'])
            for policy in ['on_demand','lru','context']:w.writerow(run(policy,files,trace,a.budget))
if __name__=='__main__':main()
