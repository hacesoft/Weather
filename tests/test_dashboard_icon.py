# 2026-12-12 – regresní test identity webového widgetu v modelu Dashboardu NC35.
# Předpony: s = text, n = číslo, o = objekt, b = bool.
# Test nepoužívá živou instanci Nextcloudu ani meteorologická data.
from pathlib import Path
from io import BytesIO
from tempfile import TemporaryDirectory
from PIL import Image
from playwright.sync_api import sync_playwright
import shutil
import base64

# Vstup: kořen projektu; výstup: výsledek testů; vedlejší účinky: dočasná HTML stránka a Chromium.
o_root = Path(__file__).resolve().parents[1]
b_family = 'familytree' in o_root.name or (o_root/'src/lib/Dashboard/FamilyTreeWidget.php').exists()
s_app = 'hc_familytree' if b_family else 'hc_weather'
s_icon = 'icon-hc-familytree' if b_family else 'icon-hc-weather-dashboard'
s_css = 'dashboard.css' if b_family else 'style.css'
s_uri = 'https://dashboard.test/'+s_app+'/css/'+s_css
s_svg = 'data:image/svg+xml;base64,'+base64.b64encode((o_root/'src/img/app.svg').read_bytes()).decode()


def fn_color_pixels(o_locator):
    """Změří skutečně vykreslené barevné pixely; vstup locator, výstup int, pořídí snímek."""
    o_img = Image.open(BytesIO(o_locator.screenshot())).convert('RGB')
    if b_family:
        return sum(1 for n_r,n_g,n_b in o_img.getdata() if n_g>n_r+15 and n_g>n_b+15)
    return sum(1 for n_r,n_g,n_b in o_img.getdata() if max(n_r,n_g,n_b)-min(n_r,n_g,n_b)>40)


with TemporaryDirectory() as s_temp, sync_playwright() as o_pw:
    o_fixture=Path(s_temp)/'dashboard.html'
    o_fixture.write_text(f'''<!doctype html><meta charset="utf-8"><style>
    body {{font: 16px sans-serif; background:#fff;color:#222;}}
    [data-theme=dark] body {{background:#171717;color:#fff;}}
    .panel--header h2,label {{display:flex;align-items:center;gap:8px;}}
    .panel--header h2 span,.panels label span,.panels label img {{width:32px;height:32px;display:inline-block;filter:grayscale(1);}}
    .panel--header h2 span {{background:transparent;mask-image:linear-gradient(black,black);}}
    .icon-other {{background:#555!important;}}
    .panels label {{width:200px;}}
    </style><link rel="stylesheet" href="{s_uri}">
    <main id="app-dashboard"><div class="panel"><div class="panel--header"><h2><span id="target" class="{s_icon}" aria-hidden="true"></span>Test</h2></div><div class="panel--content"><div id="root" data-id="{s_app}"></div></div></div>
    <div class="panel"><div class="panel--header"><h2><span id="other" class="icon-other"></span>Other</h2></div></div></main>
    <ol class="panels"><li class="panel-{s_app}"><label id="chooser"><img alt="" src="{s_svg}">Test</label></li><li class="panel-{s_app}"><label><span id="chooser-class" class="{s_icon}"></span>Test</label></li><li class="panel-other"><label><img id="other-img" src="{s_svg}" alt="">Other</label></li></ol>''',encoding='utf-8')
    o_browser=o_pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--allow-file-access-from-files'])
    for s_theme in ('light','dark'):
        for n_width in (1280,375):
            o_page=o_browser.new_page(viewport={'width':n_width,'height':750})
            o_page.set_content(o_fixture.read_text().replace(f'<link rel="stylesheet" href="{s_uri}">',''))
            o_page.add_style_tag(content=(o_root/'src/css'/s_css).read_text().replace('../img/app.svg',s_svg))
            o_page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',s_theme)
            for s_selector in ('#target','#chooser','#chooser-class'):
                assert fn_color_pixels(o_page.locator(s_selector))>10,(s_theme,n_width,s_selector)
            assert o_page.locator('#target').evaluate('el=>getComputedStyle(el).filter')=='none'
            assert o_page.locator('#target').evaluate('el=>getComputedStyle(el).maskImage')=='none'
            assert o_page.locator('#other').evaluate('el=>getComputedStyle(el).filter')=='grayscale(1)'
            assert o_page.locator('#other-img').evaluate('el=>getComputedStyle(el).display')!='none'
            if b_family:
                o_page.evaluate('''() => {window.OC={generateUrl:p=>p,getLanguage:()=> 'cs'};window.OCA={Dashboard:{register:(id,fn)=>fn(document.getElementById('root'))}};window.fetch=async()=>({ok:true,json:async()=>({trees:1,people:3,favorite:{id:5,name:'Test'}})});}''')
                o_page.add_script_tag(path=str(o_root/'src/js/dashboard.js'))
                o_target=o_page.locator('.hc-ft-widget-icon');o_target.wait_for()
                assert o_target.text_content()=='🌳'
                assert fn_color_pixels(o_target)>10
                assert o_page.locator('.hc-ft-widget-favorite').get_attribute('href').endswith('?treeId=5')
            else:
                assert 'data:image/svg+xml' in o_page.locator('#target').evaluate('el=>getComputedStyle(el).backgroundImage')
            o_page.close();print(f'PASS {s_app} {s_theme} {n_width}px')
    o_browser.close()
