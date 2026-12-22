"""發布前跑一次：幫每個程式檔的網址加上版本號，手機才不會拿到新舊混在一起的檔案。

在網站資料夾裡直接更新：  python3 tools/publish.py
從別的資料夾複製過去：    python3 tools/publish.py /路徑/homepage/words
"""
import pathlib
import re
import shutil
import sys
import time

here = pathlib.Path(__file__).resolve().parent.parent
site = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here
if site != here:
    shutil.copytree(here, site, dirs_exist_ok=True)

v = time.strftime('%y%m%d%H%M%S')
for f in [site / 'app.js', *sorted((site / 'lib').glob('*.js'))]:
    s = f.read_text('utf-8')
    s = re.sub(r"(from\s+|import\()'(\.{1,2}/(?!vendor|\.\./vendor)[\w./-]+\.js)(?:\?v=\d+)?'", rf"\1'\2?v={v}'", s)
    f.write_text(s, 'utf-8')
page = site / 'index.html'
page.write_text(re.sub(r'(src|href)="(app\.js|style\.css)(?:\?v=\d+)?"', rf'\1="\2?v={v}"', page.read_text('utf-8')), 'utf-8')
print('版本', v)
