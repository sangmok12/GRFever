import json,re,collections,hashlib
from pathlib import Path
rows=json.load(open('/tmp/school-raw.json')); schools=[]
for r in rows:
 addr=(r['RDNMADR'] or r['LNMADR']).strip();parts=addr.split();province=parts[0]
 district='세종시' if province=='세종특별자치시' else parts[1]
 assert district.endswith(('시','군','구')),(r['SCHOOL_NM'],addr)
 schools.append(dict(id=r['SCHOOL_ID'],name=r['SCHOOL_NM'],province=province,district=district,level=r['SCHOOL_SE'],address=addr,source_date=r['REFERENCE_DATE']))
schools.sort(key=lambda s:(s['province'],s['district'],s['level'],s['name'],s['id']))
meta={'source':'공공데이터포털 전국초중등학교위치표준데이터','url':'https://www.data.go.kr/data/15021148/standard.do','fetchedAt':'2026-12-06','sourceDate':sorted(set(s['source_date'] for s in schools)),'count':len(schools),'levels':dict(collections.Counter(s['level'] for s in schools)),'sha256':hashlib.sha256(open('/tmp/school-raw.json','rb').read()).hexdigest()}
assert len(schools)==12004 and len({s['id'] for s in schools})==12004
Path('public/schools.json').write_text(json.dumps({'meta':meta,'schools':schools},ensure_ascii=False,separators=(',',':')))
Path('data/school-source.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
def quote(x):return "'"+str(x).replace("'","''")+"'"
for i in range(0,len(schools),750):
 chunk=schools[i:i+750]
 sql='insert into public.gr_schools(id,name,province,district,level,address,source_date) values '+','.join('('+','.join(quote(s[k]) for k in ['id','name','province','district','level','address','source_date'])+')' for s in chunk)+' on conflict(id) do update set name=excluded.name,province=excluded.province,district=excluded.district,level=excluded.level,address=excluded.address,source_date=excluded.source_date;'
 Path(f'/tmp/gr-seed-{i//750:02}.sql').write_text(sql)
print(json.dumps(meta,ensure_ascii=False))

# Keep the source snapshot lossless and regenerate the public asset during builds.
import gzip
Path("data/schools.json.gz").write_bytes(gzip.compress(Path("public/schools.json").read_bytes(),mtime=0))
