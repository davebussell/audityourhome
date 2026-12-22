"""Drives My Home in a browser at 1280 and 375 px against a stand-in for Supabase (no account, no email, no network but the weather).
Build first with PUBLIC_SUPABASE_URL=https://ayhtest.supabase.co PUBLIC_SUPABASE_KEY=sb_publishable_test FORMS=netlify npm run build
Usage: python3 tools/account/test-app.py [folder for screenshots]
"""
import base64, datetime as dt, functools, http.server, json, re, sys, threading, time, urllib.parse, urllib.request, uuid
from playwright.sync_api import sync_playwright
shots = sys.argv[1] if len(sys.argv) > 1 else None
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory='dist-ca'); H.log_message = lambda *a: None
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory='dist-ca', **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 4418), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = 'http://127.0.0.1:4418'; UID = '00000000-0000-0000-0000-00000000000a'; n_ok = 0
def ok(c, what):
    global n_ok
    if not c: raise SystemExit(f'FAILED: {what}')
    n_ok += 1
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
USER = {'id': UID, 'aud': 'authenticated', 'role': 'authenticated', 'email': 'ann@test.invalid', 'app_metadata': {}, 'user_metadata': {}, 'created_at': '2026-12-22T00:00:00Z'}
WX = {}
def weather(u):
    if u not in WX: WX[u] = urllib.request.urlopen(u, timeout=60).read()
    return WX[u]
def run(p, width):
    db = {t: [] for t in ('homes', 'audits', 'needs', 'reminders', 'match_requests', 'program_updates', 'bills', 'usage_profiles', 'rooms', 'need_entries')}
    db['profiles'] = [{'id': UID, 'email': USER['email'], 'full_name': 'Ann Test', 'is_admin': False}]; db['alert_prefs'] = [{'user_id': UID}]
    calls, posted, errs = [], [], []
    def api(route):
        r = route.request; u = urllib.parse.urlparse(r.url); q = dict(urllib.parse.parse_qsl(u.query))
        cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        def out(o, s=200): route.fulfill(status=s, headers=cors, content_type='application/json', body=json.dumps(o))
        if r.method == 'OPTIONS': return route.fulfill(status=200, headers=cors)
        if u.path.endswith('/otp'): calls.append(json.loads(r.post_data)); return out({})
        if u.path.endswith('/verify'):
            ex = int(time.time()) + 3600
            return out({'access_token': f"{b64({'alg': 'HS256'})}.{b64({'sub': UID, 'exp': ex, 'email': USER['email']})}.x", 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': ex, 'refresh_token': 'r', 'user': USER})
        if u.path.endswith('/user'): return out(USER)
        if '/rpc/' in u.path: calls.append(u.path); return out({} if 'claim' in u.path else 'id')
        t = u.path.split('/')[-1]; one = 'vnd.pgrst.object' in (r.headers.get('accept') or '')
        flt = {k: v[3:] for k, v in q.items() if v.startswith('eq.')}
        hit = lambda x: all(str(x.get(k)) == v for k, v in flt.items() if k != 'user_id')
        if r.method == 'GET': rows = [x for x in db[t] if hit(x)]; return out((rows or [None])[0] if one else rows)
        if r.method == 'POST':
            b = json.loads(r.post_data); new = [{'id': str(uuid.uuid4()), 'user_id': UID, 'status': 'todo', **x} for x in (b if isinstance(b, list) else [b])]
            for x in new:
                if t == 'homes': x.setdefault('secondary', [])
                if t == 'rooms': x.setdefault('issues', [])
            db[t] += new; return out(new[0] if one else new, 201)
        if r.method == 'PATCH':
            for x in db[t]:
                if hit(x): x.update(json.loads(r.post_data))
            return out([])
        if r.method == 'DELETE': db[t] = [x for x in db[t] if not hit(x)]; return out([])
    c = p.chromium.launch().new_context(viewport={'width': width, 'height': 900}, device_scale_factor=1, has_touch=width < 500)
    c.route(re.compile(r'googletagmanager\.com|google-analytics\.com|clarity\.ms'), lambda r: r.abort())
    c.route('https://ayhtest.supabase.co/**', api)
    c.route('https://api.weather.gc.ca/**', lambda r: r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=weather(r.request.url)))
    c.route(re.compile(re.escape(B) + r'/$'), lambda r: (posted.append(urllib.parse.parse_qs(r.request.post_data)), r.fulfill(status=200, body='ok')) if r.request.method == 'POST' else r.continue_())
    g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: print('  console:', m.text[:300]) if m.type in ('error','warning') and 'ERR_FAILED' not in m.text else None); g.on('dialog', lambda d: d.accept())
    snap = lambda name: shots and g.screenshot(path=f'{shots}/{width}-{name}.png', full_page=True)
    wide = lambda what: ok(g.evaluate('document.documentElement.scrollWidth') <= width, f'no sideways scroll: {what} at {width}')
    sec = lambda i: (g.click(f'.acct-nav a[href="#{i}"]'), g.wait_for_selector(f'section#{i}:not([hidden])'))
    # signed out: the example, then the two doors
    g.goto(f'{B}/account/'); g.wait_for_selector('.acct-preview .fd h3'); wide('signed out'); snap('signed-out')
    ok(g.locator('h1').count() == 1, 'one h1'); ok('it’s working' in g.inner_text('.acct-preview') or 'On your bills' in g.inner_text('.acct-preview'), 'the example shows a checked upgrade')
    g.click('.si-tab >> text=Sign in'); g.fill('#signin input[type=email]', 'ann@test.invalid'); g.click('#signin button[type=submit]'); g.wait_for_selector('.code-in')
    ok([x for x in calls if isinstance(x, dict)][-1]['create_user'] is False, 'sign in never makes an account')
    g.click('text=Use a different email'); g.click('.si-tab >> text=Create a free account'); g.fill('#signin input[name=name]', 'Ann'); g.fill('#signin input[type=email]', 'ann@test.invalid'); g.click('#signin button[type=submit]'); g.wait_for_selector('.code-in')
    last = [x for x in calls if isinstance(x, dict)][-1]; ok(last['create_user'] is True and last['data']['full_name'] == 'Ann', 'sign up makes one, with the name')
    g.fill('.code-in', '12345678'); g.click('#signin button[type=submit]'); g.wait_for_selector('.acct-bar'); g.wait_for_selector('#ov-next .fd'); wide('empty overview')
    ok('Alerts' not in g.inner_text('.acct-nav'), 'alerts are not offered while nothing sends them')
    # home
    sec('home'); g.fill('[name=postal_code]', 'K2B 7J4'); g.locator('[name=postal_code]').blur(); g.select_option('[name=city_slug]', 'ottawa'); g.select_option('[name=era]', '1966-1980'); g.select_option('[name=heating]', 'gas'); g.select_option('[name=heating_age]', 'new'); g.fill('[name=area_sqft]', '2300'); snap('home'); wide('home')
    g.click('#home button[type=submit]'); g.wait_for_function("document.querySelector('#home button[type=submit]')?.textContent==='Save home'"); ok(db['homes'][0]['city_slug'] == 'ottawa' and db['homes'][0]['area_sqft'] == 2300, 'the home is saved')
    # one bill by hand, an overlap refused, then a file built from the real weather
    sec('energy'); g.select_option('#energy [name=fuel]', 'gas'); g.fill('#energy [name=start_on]', '2024-06-01'); g.fill('#energy [name=end_on]', '2024-06-30'); g.fill('#energy [name=usage]', '52'); g.click('#energy form button[type=submit]'); g.wait_for_selector('.eb'); ok(len(db['bills']) == 1, 'a typed bill is saved')
    st = next(u for u in WX); T = {f['properties']['LOCAL_DATE'][:10]: f['properties']['MEAN_TEMPERATURE'] for f in json.loads(WX[st])['features']}
    rows, y, m = ['Start Date,End Date,Usage (m3)'], 2024, 7
    while (y, m) <= (2026, 11):
        a = dt.date(y, m, 1); z = (a + dt.timedelta(32)).replace(day=1) - dt.timedelta(1); k = .45 * (.8 if a > dt.date(2026, 1, 5) else 1); s = 0
        for i in range((z - a).days + 1): t = T.get(str(a + dt.timedelta(i))); s += 1.6 + k * max(0, 16 - (5 if t is None else t))
        rows.append(f'{a},{z},{s:.0f}'); y, m = (y, m + 1) if m < 12 else (y + 1, 1)
    g.click('text=Read a file from your utility'); g.set_input_files('#en-file', {'name': 'gas.csv', 'mimeType': 'text/csv', 'buffer': '\n'.join(rows).encode()}); g.wait_for_selector('.ey-big'); ok(len(db['bills']) == 30, f"29 months read from the file ({len(db['bills'])})")
    # an upgrade finished in January 2026 that cut heating by a fifth
    db['needs'].append({'id': 'n1', 'user_id': UID, 'home_id': db['homes'][0]['id'], 'title': 'Air sealing', 'category': 'air-sealing', 'status': 'done', 'done_on': '2026-01-04', 'cost_low': 400, 'cost_high': 1500, 'source': 'planner'})
    # hourly electricity: Green Button XML, winter 2026, charging a car at night
    t0 = int(dt.datetime(2026, 1, 1, 5, tzinfo=dt.timezone.utc).timestamp()); rd = ''.join(f'<espi:IntervalReading><espi:timePeriod><espi:duration>3600</espi:duration><espi:start>{t0+i*3600}</espi:start></espi:timePeriod><espi:value>{(6000 if i % 24 in (23, 0, 1, 2) else 700)}</espi:value></espi:IntervalReading>' for i in range(59 * 24))
    xml = f'<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:espi="http://naesb.org/espi"><entry><content><espi:ReadingType><espi:powerOfTenMultiplier>0</espi:powerOfTenMultiplier><espi:uom>72</espi:uom></espi:ReadingType></content></entry><entry><content><espi:IntervalBlock>{rd}</espi:IntervalBlock></content></entry></feed>'
    g.click('text=Read a file from your utility'); g.set_input_files('#en-file', {'name': 'gb.xml', 'mimeType': 'text/xml', 'buffer': xml.encode()}); g.wait_for_selector('.eh svg')
    txt = g.inner_text('#energy'); snap('energy'); wide('energy')
    ok(len(db['usage_profiles']) == 1 and 'readings' not in json.dumps(db['usage_profiles'][0]).lower() and len(json.dumps(db['usage_profiles'][0])) < 4000, 'only sums of the hourly data are saved')
    ok(txt.index('Ultra-Low Overnight') < txt.index('Time-of-Use'), 'night charging makes the overnight plan cheapest'); ok('postal codes starting K2' in txt and 'Heat needed in a year' in txt, 'compared with homes in K2')
    # map
    sec('map'); g.click('text=+ Bedroom'); g.wait_for_selector('.hm-room'); g.click('text=+ Kitchen'); g.wait_for_function("document.querySelectorAll('.hm-room').length===2")
    g.check('.hm-side [name=issues][value=drafty]'); g.click('.hm-side button[type=submit]'); g.wait_for_function("document.querySelector('.hm-room.t-cold')"); ok(db['rooms'][1]['issues'] == ['drafty'], 'a problem is saved on the room')
    g.evaluate("document.querySelector('.hm-canvas').scrollIntoView({block:'center',behavior:'instant'})"); b = g.locator('.hm-room').first.locator('rect').first.bounding_box(); x0 = db['rooms'][0]['x'], db['rooms'][0]['y']; g.mouse.move(b['x'] + 8, b['y'] + 8); g.mouse.down(); g.mouse.move(b['x'] + 12, b['y'] + 60, steps=5); g.mouse.move(b['x'] + 10, b['y'] + b['height'] * 1.8, steps=6); g.mouse.up(); g.wait_for_timeout(200); ok((db['rooms'][0]['x'], db['rooms'][0]['y']) != x0, 'dragging a room moves it')
    if width < 500:
        # a swipe that starts on a room nobody has picked scrolls the page and leaves the room alone
        g.locator('.hm-tab').first.click(); g.locator('.hm-tab.is-on').wait_for(); g.locator('.hm-tab', has_text='Main floor').click(); g.wait_for_timeout(150)
        g.evaluate("document.querySelector('.hm-canvas').scrollIntoView({block:'center',behavior:'instant'})"); b = g.locator('.hm-room').first.bounding_box(); x0 = db['rooms'][0]['x'], db['rooms'][0]['y']; y0 = g.evaluate('scrollY')
        cdp = c.new_cdp_session(g); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2; T = lambda t, y: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': cx, 'y': y}]})
        T('touchStart', cy)
        for d in range(10, 160, 15): T('touchMove', cy - d); g.wait_for_timeout(16)
        T('touchEnd', 0); g.wait_for_timeout(700)
        ok(g.evaluate('scrollY') > y0 + 40, 'a swipe over a room scrolls the page'); ok((db['rooms'][0]['x'], db['rooms'][0]['y']) == x0, 'and does not move the room')
        g.evaluate("document.querySelector('.hm-canvas').scrollIntoView({block:'center',behavior:'instant'})"); b = g.locator('.hm-room').first.bounding_box(); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        T('touchStart', cy); T('touchEnd', 0); g.wait_for_timeout(300); ok(g.locator('.hm-room.is-on').count() == 1, 'a tap picks a room')
        b = g.locator('.hm-room.is-on rect').first.bounding_box(); cx, cy = b['x'] + b['width'] / 3, b['y'] + b['height'] / 3; T('touchStart', cy)
        for d in range(8, 60, 8): T('touchMove', cy + d); g.wait_for_timeout(16)
        T('touchEnd', 0); g.wait_for_timeout(300); ok((db['rooms'][0]['x'], db['rooms'][0]['y']) != x0, 'a picked room can be dragged with a finger')
    g.evaluate("location.hash = 'main'"); g.wait_for_timeout(200); ok(g.locator('#map').is_visible(), 'the skip link leaves the open section alone'); g.evaluate("location.hash = 'map'"); g.wait_for_timeout(100)
    g.locator('.hm-room').first.focus(); w0 = db['rooms'][0]['w']; g.keyboard.press('Shift+ArrowRight'); g.wait_for_timeout(700); ok(db['rooms'][0]['w'] == w0 + 1, 'Shift and an arrow resize it'); snap('map'); wide('map')
    # next, add to plan, spending, verified
    sec('next'); g.wait_for_selector('#next-out .fd'); nx = g.inner_text('#next'); snap('next'); wide('next'); ok('Ultra-Low Overnight is your cheapest electricity plan' in nx, 'the plan finding'); ok('Air sealing' not in [x['title'] for x in db['needs'][1:]], 'not added twice')
    sec('plan') ; g.reload(); g.wait_for_selector('#plan:not([hidden]) .led'); g.wait_for_selector('[data-verify] .insight'); v = g.inner_text('[data-verify]'); pct = int(re.search(r'(\d+)% less', v)[1]); ok(12 <= pct <= 22, f'the saving is found on the bills: {v}')
    g.click('.led summary'); g.fill('.led [name=amount]', '1180'); g.fill('.led [name=company]', '=Crew'); g.click('.led form button'); g.wait_for_selector('.led summary >> text=paid $1,180'); ok(db['need_entries'][0]['amount'] == 1180, 'a cost is recorded'); snap('plan'); wide('plan')
    with g.expect_download() as d: g.click('text=Download my costs')
    ok("\"'=Crew\"" in open(d.value.path(), encoding='utf-8-sig').read(), 'a company name can’t run as a spreadsheet formula')
    # a request goes through the site's own form, so replies and routing are unchanged
    sec('match'); g.check('#match [name=consent]'); g.click('#match form button[type=submit]'); g.wait_for_timeout(600); ok(posted and posted[0]['form-name'] == ['audit-request'] and posted[0]['postal'] == ['K2B7J4'] and posted[0]['context'] == ['my-home-energy-audit'], 'the request reaches the audit-request form'); snap('match'); wide('match')
    sec('overview'); g.wait_for_selector('#ov-next .fd'); snap('overview'); wide('overview'); sec('account'); wide('account')
    g.goto(f'{B}/privacy/'); wide('privacy'); pt = g.inner_text('main'); ok('one participating company' in pt and 'Email alerts' not in pt and 'never uploaded' in pt, 'privacy page matches what is switched on')
    g.goto(f'{B}/programs/alberta-clean-energy-improvement-program/'); ok(g.locator('form[name=audit-request]').count() == 1, 'request forms still go to Netlify')
    ok(not errs, f'no script errors: {errs[:2]}'); c.close()
with sync_playwright() as p:
    for w in (1280, 375): run(p, w); print(w, 'passed')
print(f'{n_ok} checks passed')
