"""Build src/data/energuide-bench.json from NRCan's EnerGuide Rating System Open Data.

Source: https://open.canada.ca/data/en/dataset/0a7619fd-2ffe-44b5-9027-3dfcec0866fd (Open Government Licence - Canada).
Usage: python3 build_bench.py <folder holding 2023.csv 2024.csv 2025.csv> <out.json>
One row per address: its latest first-visit ("D") evaluation, houses only, plausible values only.
Groups: first two characters of the postal code x year built (50 homes or more), then province x year built, then Canada.
The figures are modelled for standard living conditions, not metered: never present one as a bill.
Do not compare a bill with EGHDESHTLOSS (design heat loss): it leaves out sun, people and appliances, so even inside the model it is
about 1.6 times what the same house's heating fuel implies (checked 2026-12-22). Heat delivered in a year is like for like.
"""
import json, sys, duckdb
src, out = sys.argv[1], sys.argv[2]
YEARS = ['2023', '2024', '2025']
c = duckdb.connect(':memory:'); c.execute("set memory_limit='7GB'")
files = str([f'{src}/{y}.csv' for y in YEARS])
d = lambda col: f'try_cast({col} as double)'
c.execute(f"""create table r as select EVALTYPE et, HOUSEID hid, upper(CLIENTPCODE) fsa, PROVINCE pr, try_cast(YEARBUILT as int) yb,
 {d('FLOORAREA')} fa, {d('AIR50P')} ach, {d('ERSRATING')} gj, {d('EGHDESHTLOSS')} w, FURNACEFUEL ff,
 (coalesce({d('EGHHEATFCONSE')},0)+coalesce({d('EGHHEATFCONSG')},0)+coalesce({d('EGHHEATFCONSO')},0)+coalesce({d('EGHHEATFCONSP')},0)) * {d('EGHFURSEASEFF')}/100 heat, {d('EGHFURSEASEFF')} eff, coalesce({d('EGHHEATFCONSW')},0) wood,
 {d('EGHHLAIR')} la, {d('EGHHLCEILING')} lc, {d('EGHHLWALLS')} lw, {d('EGHHLFOUND')} lf, {d('EGHHLWINDOOR')} lwd, coalesce({d('EGHHLEXPOSEDFLR')},0) lx, ENTRYDATE ed
 from read_csv({files}, header=true, all_varchar=true, union_by_name=true, ignore_errors=true, quote='"')
 where DATASET='SOC' and TYPEOFHOUSE in ('Single Detached','Double/Semi-detached','Row house, end unit','Row house, middle unit')""")
ERA = """case when yb<1700 or yb>2026 then null when yb<1946 then 'pre-1946' when yb<1966 then '1946-1965' when yb<1981 then '1966-1980'
 when yb<1996 then '1981-1995' when yb<2011 then '1996-2010' else '2011-plus' end"""
c.execute(f"""create table h as select *, {ERA} era, substr(fsa,1,2) a2 from (
  select *, row_number() over (partition by hid order by ed desc) n from r where et='D') where n=1
  and gj between 15 and 800 and fa between 40 and 1000 and ach between 0.3 and 40 and w between 1500 and 80000 and la+lc+lw+lf+lwd>0""")
AGG = """count(*) n, quantile_cont(gj,[.25,.5,.75]) gj, quantile_cont(gj/fa,[.25,.5,.75]) gjm, quantile_cont(ach,[.25,.5,.75]) ach,
 quantile_cont(heat/fa/3.6,[.25,.5,.75]) filter (where eff between 50 and 100 and wood=0 and heat/fa between 30 and 3000) hm, median(fa) fa, [avg(x) for x in [1]] z,
 median(la/(la+lc+lw+lf+lwd+lx)) s_air, median(lc/(la+lc+lw+lf+lwd+lx)) s_ceil, median(lw/(la+lc+lw+lf+lwd+lx)) s_wall,
 median(lf/(la+lc+lw+lf+lwd+lx)) s_fnd, median(lwd/(la+lc+lw+lf+lwd+lx)) s_win""".replace("[avg(x) for x in [1]] z,", "")
def rows(key, where, floor):
    cur = c.execute(f"select {key} k, era, {AGG} from h where era is not null and {where} group by 1,2 having count(*)>={floor} order by 1,2")
    o = {}
    for k, era, n, gj, gjm, ach, hm, fa, *s in cur.fetchall():
        o.setdefault(k, {})[era] = [n, [round(x) for x in gj], [round(x, 2) for x in gjm], [round(x, 1) for x in ach], [round(x) for x in hm], round(fa), [round(x * 100) for x in s]]
    return o
res = {
  '_about': 'NRCan EnerGuide Rating System Open Data (Open Government Licence - Canada), built by tools/energuide/build_bench.py. Modelled for standard living conditions, not metered.',
  'source': 'https://open.canada.ca/data/en/dataset/0a7619fd-2ffe-44b5-9027-3dfcec0866fd', 'years': YEARS,
  'cols': ['homes', 'rating GJ/yr p25 p50 p75', 'GJ per m2', 'ACH50', 'heat delivered, kWh per m2 a year (homes without a heat pump or wood)', 'median floor area m2 (volume / 2.5)', 'heat loss % air, ceiling, walls, foundation, windows and doors'],
  'homes': c.execute('select count(*) from h').fetchone()[0],
  'area': rows('a2', "regexp_matches(a2,'^[A-Z][0-9]$')", 50), 'prov': rows('pr', 'pr is not null', 50), 'ca': rows("'CA'", 'true', 50),
}
c.execute("""create table p as select a.pr, a.ff, a.gj b, e.gj a, a.ach ab, e.ach aa from h a join (select * from (select *, row_number() over (partition by hid order by ed desc) n from r where et='E') where n=1) e using(hid)
  where e.ed>a.ed and e.gj between 5 and 800 and e.ach between 0.3 and 40""")
res['beforeAfter'] = {k: {'homes': n, 'dropPct': [round(x*100) for x in q], 'gj': [round(b), round(a)]} for k, n, q, b, a in
  c.execute("select coalesce(pr,'?'),count(*),quantile_cont((b-a)/b,[.25,.5,.75]),median(b),median(a) from p group by 1 having count(*)>=200 union all select 'CA',count(*),quantile_cont((b-a)/b,[.25,.5,.75]),median(b),median(a) from p order by 1").fetchall()}
json.dump(res, open(out, 'w'), separators=(',', ':'))
print(res['homes'], len(res['area']), {k: res['ca']['CA'][k] for k in res['ca']['CA']}); print(res['beforeAfter']); print('K1', res['area'].get('K1'))
