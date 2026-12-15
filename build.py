from pathlib import Path
from urllib.parse import quote


root = Path(__file__).resolve().parent
docs = root / "docs"


def read(name):
    return (docs / name).read_text(encoding="utf-8")


def bundle():
    html = read("index.html")
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + read("style.css") + "</style>")
    slot = '<div id="robot" role="img" aria-label="책상 위의 가상 리치 미니">'
    html = html.replace(slot, slot + read("scene.svg"))
    html = html.replace('href="sample.csv" download', 'href="data:text/csv;charset=utf-8,' + quote(read("sample.csv")) + '" download="sample.csv"')
    scripts = []
    for name in ("core", "excel", "sheets", "reminders", "conversation", "sound", "speech", "motion", "app"):
        content = read(name + ".mjs")
        lines = [line.removeprefix("export ") for line in content.splitlines() if not line.startswith("import ")]
        scripts.append("\n".join(lines))
    script = '<script type="module">\n' + "\n\n".join(scripts) + '\n</script>'
    return html.replace('<script type="module" src="app.mjs"></script>', script)


if __name__ == "__main__":
    (root / "index.html").write_text(bundle(), encoding="utf-8")
