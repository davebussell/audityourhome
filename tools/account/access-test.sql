create temp table ok (n int, what text); grant all on ok to public;
create function pg_temp.as_user(u text, e text default '') returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claim.email', e, false) $$;
create function pg_temp.must(b boolean, what text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %', what; end if; insert into ok values (1, what); end $$;
create function pg_temp.refused(q text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then insert into ok values (1, what); return; end; raise exception 'NOT REFUSED: %', what; end $$;
insert into auth.users (id, email, email_confirmed_at) values
 ('00000000-0000-0000-0000-00000000000a','ann@test.invalid',now()),('00000000-0000-0000-0000-00000000000b','bob@test.invalid',now()),('00000000-0000-0000-0000-00000000000d','dave@clickshift.ca',now());
select pg_temp.must((select is_admin from public.profiles where email='dave@clickshift.ca') and not (select is_admin from public.profiles where email='ann@test.invalid'), 'only the listed address is an admin');

set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','ann@test.invalid');
insert into public.homes (id, label, province, area_sqft) values ('10000000-0000-0000-0000-000000000001','Ann','ON',1800);
insert into public.bills (home_id, fuel, start_on, end_on, usage, cost) values ('10000000-0000-0000-0000-000000000001','gas','2026-01-01','2026-01-31',310,140.55);
insert into public.usage_profiles (home_id, data) values ('10000000-0000-0000-0000-000000000001','{"kwh":1}');
insert into public.rooms (home_id, name, w, d, issues) values ('10000000-0000-0000-0000-000000000001','Bedroom',12,11,'{cold,drafty}');
insert into public.needs (id, home_id, title) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Attic');
insert into public.need_entries (need_id, kind, amount) values ('20000000-0000-0000-0000-000000000001','cost',2400);
select pg_temp.must((select count(*) from public.bills)=1 and (select count(*) from public.need_entries)=1, 'an owner sees her own rows');
select pg_temp.refused($$insert into public.bills (home_id,fuel,start_on,end_on,usage) values ('10000000-0000-0000-0000-000000000001','gas','2026-01-01','2026-02-01',5)$$,'the same bill twice');
select pg_temp.refused($$insert into public.bills (home_id,fuel,start_on,end_on,usage) values ('10000000-0000-0000-0000-000000000001','gas','2026-03-01','2026-02-01',5)$$,'a bill that ends before it starts');
select pg_temp.refused($$insert into public.rooms (home_id,name,w,d,issues) values ('10000000-0000-0000-0000-000000000001','x',9,9,'{haunted}')$$,'an unknown room problem');
select pg_temp.refused($$insert into public.need_entries (need_id,kind) values ('20000000-0000-0000-0000-000000000001','cost')$$,'a cost with no amount');
select pg_temp.refused($$update public.profiles set is_admin=true$$,'making yourself an admin');
select public.create_match_request('{"consent":"true","service":"insulation"}');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','bob@test.invalid');
select pg_temp.must((select count(*) from public.bills)+(select count(*) from public.rooms)+(select count(*) from public.usage_profiles)+(select count(*) from public.need_entries)+(select count(*) from public.homes)=0, 'a stranger sees nothing');
select pg_temp.refused($$insert into public.bills (home_id,fuel,start_on,end_on,usage) values ('10000000-0000-0000-0000-000000000001','gas','2026-04-01','2026-04-30',5)$$,'a stranger adding a bill to her home');
select pg_temp.refused($$insert into public.bills (user_id,home_id,fuel,start_on,end_on,usage) values ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000001','gas','2026-04-01','2026-04-30',5)$$,'a stranger writing as her');
select pg_temp.refused($$insert into public.need_entries (need_id,kind,amount) values ('20000000-0000-0000-0000-000000000001','cost',1)$$,'a stranger adding a cost to her upgrade');
update public.bills set usage=0; delete from public.rooms;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d','dave@clickshift.ca');
select pg_temp.must((select count(*) from public.homes)=1, 'an admin sees the home of someone who asked to be matched');
select pg_temp.must((select count(*) from public.bills)+(select count(*) from public.rooms)+(select count(*) from public.usage_profiles)+(select count(*) from public.need_entries)=0, 'an admin never sees bills, rooms, hourly data or spending');

reset role; set role anon; select pg_temp.as_user('');
select pg_temp.refused('select * from public.bills','signed out: bills'); select pg_temp.refused('select * from public.rooms','signed out: rooms'); select pg_temp.refused('select * from public.usage_profiles','signed out: hourly data'); select pg_temp.refused('select * from public.need_entries','signed out: spending'); select pg_temp.refused('select * from public.homes','signed out: homes');
reset role;
select pg_temp.must((select usage from public.bills)=310 and (select count(*) from public.rooms)=1, 'her rows are unchanged by the stranger');
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','ann@test.invalid');
select pg_temp.refused($$insert into public.rooms (home_id,name,w,d) select '10000000-0000-0000-0000-000000000001','r'||g,9,9 from generate_series(1,250) g$$,'more rooms than an account can hold');
select public.delete_my_account(); reset role;
select pg_temp.must((select count(*) from public.bills)+(select count(*) from public.rooms)+(select count(*) from public.usage_profiles)+(select count(*) from public.need_entries)+(select count(*) from public.homes)+(select count(*) from public.match_requests)=0, 'deleting the account deletes everything');
\pset format unaligned
\pset tuples_only on
select 'PASS '||count(*)||' checks' from ok;
