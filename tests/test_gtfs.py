import csv
import io
import json
import tempfile
import unittest
import zipfile
from datetime import date
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from gtfs_build import build

def table(fields,records):
    s=io.StringIO();w=csv.DictWriter(s,fieldnames=fields,lineterminator='\n');w.writeheader();w.writerows(records);return s.getvalue()

class GTFSTest(unittest.TestCase):
    def feed(self):
        data={
          'routes.txt':table(['route_id','route_short_name','route_type','route_long_name'],[
              dict(route_id='b2',route_short_name='2',route_type='3',route_long_name='Autobusas 2'),
              dict(route_id='t2',route_short_name='2',route_type='11',route_long_name='Troleibusas 2'),
              dict(route_id='b2g',route_short_name='2G',route_type='3',route_long_name='Autobusas 2G')]),
          'stops.txt':table(['stop_id','stop_name'],[dict(stop_id='a',stop_name='Stotis'),dict(stop_id='b',stop_name='Senosios plytinės'),dict(stop_id='c',stop_name='Saulėtekis')]),
          'calendar.txt':table(['service_id','monday','tuesday','wednesday','thursday','friday','saturday','sunday','start_date','end_date'],[dict(service_id='wd',monday='1',tuesday='1',wednesday='1',thursday='1',friday='1',saturday='0',sunday='0',start_date='20261101',end_date='20270101')]),
          'calendar_dates.txt':table(['service_id','date','exception_type'],[dict(service_id='wd',date='20261207',exception_type='2'),dict(service_id='wd',date='20261206',exception_type='1')]),
          'trips.txt':table(['trip_id','route_id','service_id','trip_headsign'],[dict(trip_id='trip_a',route_id='b2',service_id='wd',trip_headsign='Senosios plytinės'),dict(trip_id='trip_t',route_id='t2',service_id='wd',trip_headsign='Saulėtekis'),dict(trip_id='trip_g',route_id='b2g',service_id='wd',trip_headsign='Stotis')]),
          'stop_times.txt':table(['trip_id','arrival_time','departure_time','stop_id','stop_sequence'],[
              dict(trip_id='trip_a',arrival_time='10:00:00',departure_time='10:05:00',stop_id='a',stop_sequence='1'),
              dict(trip_id='trip_a',arrival_time='10:40:00',departure_time='10:40:00',stop_id='b',stop_sequence='2'),
              dict(trip_id='trip_t',arrival_time='11:00:00',departure_time='11:01:00',stop_id='a',stop_sequence='1'),
              dict(trip_id='trip_t',arrival_time='11:20:00',departure_time='11:20:00',stop_id='c',stop_sequence='2'),
              dict(trip_id='trip_g',arrival_time='12:00:00',departure_time='12:01:00',stop_id='b',stop_sequence='1')])}
        b=io.BytesIO()
        with zipfile.ZipFile(b,'w') as z:
            for k,v in data.items():z.writestr(k,v)
        b.seek(0)
        return zipfile.ZipFile(b)
    def test_calendar_and_first_departure_and_route_separation(self):
        with self.feed() as z:
            o=build(z,date(2026,12,6),3)
        self.assertEqual(len(o['2026-12-06']['runs']),3) # sunday added exception
        self.assertEqual(len(o['2026-12-07']['runs']),0) # monday removed exception
        self.assertEqual(len(o['2026-12-08']['runs']),3)
        r=o['2026-12-06']['runs']
        self.assertEqual([x['route'] for x in r],['A 2','T 2','A 2G'])
        self.assertEqual(r[0]['departure'],10*3600+5*60)
        self.assertEqual(r[0]['originName'],'Stotis')
        self.assertEqual(r[0]['terminalName'],'Senosios plytinės')
if __name__=='__main__':unittest.main()
