"""Green Button XML reading, in a real browser (the parser needs one). Run: python3 tools/account/test-files.py"""
import pathlib, subprocess, tempfile
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(tempfile.mkdtemp()) / 'lib.js'
subprocess.run(['npx', 'esbuild', 'src/lib/account/usage-file.ts', '--bundle', '--format=iife', '--global-name=L', '--loader:.json=json', f'--outfile={out}', '--log-level=error'], cwd=ROOT, check=True)
JS = r'''()=>{
const T0=Date.UTC(2026,0,1,5)/1000,H=744;
const rt=(id,uom,flow,len,mult=0)=>`<entry><link rel="self" href="/RT/${id}"/><content><ReadingType xmlns="http://naesb.org/espi"><flowDirection>${flow}</flowDirection><intervalLength>${len}</intervalLength><powerOfTenMultiplier>${mult}</powerOfTenMultiplier><uom>${uom}</uom></ReadingType></content></entry>`;
const mr=(u,m,t)=>`<entry><link rel="self" href="/UsagePoint/${u}/MeterReading/${m}"/><link rel="related" href="/UsagePoint/${u}/MeterReading/${m}/IntervalBlock"/><link rel="related" href="/RT/${t}"/><content><MeterReading xmlns="http://naesb.org/espi"/></content></entry>`;
const ib=(n,len,v,at='',t0=T0)=>`<entry>${at?`<link rel="up" href="/UsagePoint/${at}/IntervalBlock"/>`:''}<content><IntervalBlock xmlns="http://naesb.org/espi">${Array.from({length:n},(_,i)=>`<IntervalReading><timePeriod><duration>${len}</duration><start>${t0+i*len}</start></timePeriod><value>${v}</value></IntervalReading>`).join('')}</IntervalBlock></content></entry>`;
const f=(...x)=>`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${x.join('')}</feed>`;
const out={},go=(n,x)=>{try{const u=L.parseUsageFile(x);out[n]=[u.fuel,u.bills[0]?.usage??null,!!u.note]}catch(e){out[n]='refused'}};
go('hourly',f(rt(1,72,1,3600),ib(H,3600,1000)));
go('15 minutes',f(rt(1,72,1,900),ib(H*4,900,250)));
go('hourly and daily',f(rt(1,72,1,3600),ib(H,3600,1000),rt(2,72,1,86400),ib(31,86400,24000)));
go('hourly and billing, one type',f(rt(1,72,1,3600),ib(H,3600,1000),ib(1,2678400,744000)));
go('two meters, linked',f(rt(1,72,1,3600),mr('A',1,1),mr('B',1,1),ib(H,3600,1000,'A/MeterReading/1'),ib(H,3600,500,'B/MeterReading/1')));
go('two sets, no links',f(rt(1,72,1,3600),ib(H,3600,1000),rt(2,72,1,3600),ib(H,3600,1000)));
go('forward and reverse in turn',f(rt(1,72,1,3600),ib(H,3600,1000),rt(2,72,19,3600),ib(H,3600,300)));
go('types first, linked',f(rt(1,72,1,3600),rt(2,72,19,3600),mr('A',1,1),mr('A',2,2),ib(H,3600,1000,'A/MeterReading/1'),ib(H,3600,300,'A/MeterReading/2')));
go('types last, linked',f(mr('A',1,1),ib(H,3600,1000,'A/MeterReading/1'),mr('A',2,2),ib(H,3600,300,'A/MeterReading/2'),rt(1,72,1,3600),rt(2,72,19,3600)));
go('types first, no links',f(rt(1,72,1,3600),rt(2,72,19,3600),ib(H,3600,1000),ib(H,3600,300)));
go('only reverse',f(rt(1,72,19,3600),ib(H,3600,1000)));
go('watts',f(rt(1,38,1,3600),ib(H,3600,1000)));
go('joules',f(rt(1,31,1,86400),ib(31,86400,3e8)));
go('electricity and gas',f(rt(1,72,1,3600),ib(H,3600,1000),rt(2,42,1,86400),ib(31,86400,9)));
go('kWh by multiplier',f(rt(1,72,1,3600,3),ib(H,3600,1)));
go('gas by month',f(rt(1,42,1,2678400),ib(1,2678400,310),ib(1,2419200,280,'',T0+2678400)));
return out}'''
E = ['electricity', 744, False]
WANT = {'hourly': E, '15 minutes': E, 'hourly and daily': E, 'hourly and billing, one type': E, 'two meters, linked': ['electricity', 1116, False], 'two sets, no links': 'refused', 'forward and reverse in turn': E, 'types first, linked': E, 'types last, linked': E, 'types first, no links': 'refused', 'only reverse': 'refused', 'watts': 'refused', 'joules': 'refused', 'electricity and gas': ['electricity', 744, True], 'kWh by multiplier': E, 'gas by month': ['gas', 310, False]}
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(); g.goto('about:blank'); g.add_script_tag(path=str(out)); got = g.evaluate(JS); b.close()
bad = [k for k in WANT if got.get(k) != WANT[k]]
for k in WANT: print('ok  ' if k not in bad else 'FAIL', k, got.get(k))
raise SystemExit(1 if bad else 0)
