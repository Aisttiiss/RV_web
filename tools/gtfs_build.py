#!/usr/bin/env python3
"""Build small, public, date-specific Vilnius departures from official GTFS.
Never writes credentials or user data into public artifacts.
"""
import argparse
import csv
import io
import json
import os
import tempfile
import urllib.request
import zipfile
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

SOURCE = 'https://www.stops.lt/vilnius/vilnius/gtfs.zip'
TZ = ZoneInfo('Europe/Vilnius')

def rows(z, filename):
    if filename not in z.namelist():
        return []
    return csv.DictReader(io.TextIOWrapper(z.open(filename), encoding='utf-8-sig', newline=''))

def seconds(value):
    try:
        h, m, s = map(int, value.split(':'))
        if m > 59 or s > 59 or h < 0: return None
        return h * 3600 + m * 60 + s
    except (ValueError, AttributeError):
        return None

def route_label(route):
    number = route.get('route_short_name', '').strip()
    rtype = str(route.get('route_type', '')).strip()
    prefix = 'T' if rtype in ('11', '800') else 'A' if (rtype == '3' or (rtype.isdigit() and 700 <= int(rtype) < 800)) else '?'
    return f'{prefix} {number}'

def build(z, start_date, days):
    dates = [start_date + timedelta(days=n) for n in range(days)]
    services = {d: set() for d in dates}
    for r in rows(z, 'calendar.txt'):
        for d in dates:
            ymd = d.strftime('%Y%m%d')
            if r.get('start_date','') <= ymd <= r.get('end_date','') and r.get(d.strftime('%A').lower()) == '1':
                services[d].add(r['service_id'])
    for r in rows(z, 'calendar_dates.txt'):
        for d in dates:
            if r.get('date') == d.strftime('%Y%m%d'):
                if r.get('exception_type') == '1': services[d].add(r['service_id'])
                if r.get('exception_type') == '2': services[d].discard(r['service_id'])
    active = set().union(*services.values())
    routes = {r['route_id']: r for r in rows(z, 'routes.txt')}
    stops = {r['stop_id']: r.get('stop_name','') for r in rows(z, 'stops.txt')}
    trips = {r['trip_id']: r for r in rows(z, 'trips.txt') if r.get('service_id') in active and r.get('route_id') in routes}
    # Sort stop sequence numerically, not lexically. Track only first/last stops, not whole feed.
    endpoints = {}
    for r in rows(z, 'stop_times.txt'):
        trip_id = r.get('trip_id')
        if trip_id not in trips: continue
        try: seq = int(r['stop_sequence'])
        except (ValueError, KeyError): continue
        departure = seconds(r.get('departure_time') or r.get('arrival_time',''))
        stop_id = r.get('stop_id','')
        rec = endpoints.get(trip_id)
        if rec is None:
            endpoints[trip_id] = [seq, seq, departure, stop_id, stop_id]
        else:
            if seq < rec[0]: rec[0], rec[2], rec[3] = seq, departure, stop_id
            if seq > rec[1]: rec[1], rec[4] = seq, stop_id
    result = {}
    for d in dates:
        daily = []
        for tid, t in trips.items():
            if t['service_id'] not in services[d] or tid not in endpoints: continue
            first = endpoints[tid]
            if first[2] is None: continue
            route = routes[t['route_id']]
            # Keep stable identifier and text fields compatible with Android's JSON import.
            daily.append({'id': tid, 'route': route_label(route), 'routeType': route.get('route_type',''),
                          'routeName': route.get('route_long_name',''), 'headsign': t.get('trip_headsign',''),
                          'first': first[3], 'last': first[4], 'originName': stops.get(first[3],''),
                          'terminalName': stops.get(first[4],''), 'departure': first[2]})
        daily.sort(key=lambda r: (r['departure'], r['route'], r['originName'], r['terminalName']))
        result[d.isoformat()] = {'date': d.isoformat(), 'source': SOURCE, 'generatedAt': datetime.now(TZ).isoformat(),
                                 'timezone': 'Europe/Vilnius', 'count': len(daily), 'runs': daily}
    return result

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--zip', help='Local GTFS ZIP for offline tests')
    p.add_argument('--out', default='docs/data')
    p.add_argument('--date', help='YYYY-MM-DD, default today Europe/Vilnius')
    p.add_argument('--days', type=int, default=3)
    args = p.parse_args()
    if args.days not in range(1, 15): p.error('--days must be 1..14')
    start = datetime.strptime(args.date, '%Y-%m-%d').date() if args.date else datetime.now(TZ).date()
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    if args.zip:
        path = args.zip
    else:
        request = urllib.request.Request(SOURCE, headers={'User-Agent':'ReisoVedlys-GTFS-Builder/1.0'})
        fd, path = tempfile.mkstemp(suffix='.zip'); os.close(fd)
        try:
            with urllib.request.urlopen(request, timeout=100) as response, open(path,'wb') as target:
                import shutil; shutil.copyfileobj(response, target)
        except Exception:
            os.unlink(path); raise
    try:
        with zipfile.ZipFile(path) as z:
            for k, obj in build(z, start, args.days).items():
                dest = out / (k + '.json')
                tmp = dest.with_suffix('.tmp')
                tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                tmp.replace(dest)
                print(f'{k}: {obj["count"]} reisų')
        (out/'status.json').write_text(json.dumps({'updatedAt': datetime.now(TZ).isoformat(), 'dates': [ (start+timedelta(days=i)).isoformat() for i in range(args.days)],'source':SOURCE},ensure_ascii=False),encoding='utf-8')
        for old in out.glob('????-??-??.json'):
            if old.stem not in {(start + timedelta(days=i)).isoformat() for i in range(args.days)}: old.unlink()
    finally:
        if not args.zip: os.unlink(path)
if __name__ == '__main__': main()
