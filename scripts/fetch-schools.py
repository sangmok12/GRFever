"""Fetch the complete official public download, then normalize with import-schools.py."""
import json,urllib.request,urllib.parse,subprocess,sys
from pathlib import Path
base='https://www.data.go.kr'
with urllib.request.urlopen(base+'/download/columList.json?pk=15021148&ext=JSON',timeout=30) as r:h=json.load(r)
rows=[]
for page in range(1,(h['totalCount']+9999)//10000+1):
 p={'publicDataPk':'15021148','colNmList':h['tableVO']['colNmList'],'totalCount':h['totalCount'],'svcTableNm':h['tableVO']['svcTableNm'],'perPage':10000,'page':page}
 with urllib.request.urlopen(base+'/download/standard.json?'+urllib.parse.urlencode(p,doseq=True),timeout=60) as r:rows.extend(json.load(r))
assert len(rows)==h['totalCount'],'Incomplete source response'
Path('/tmp/school-raw.json').write_text(json.dumps(rows,ensure_ascii=False))
print('Downloaded',len(rows),'official rows. Review dates/region changes before rebuilding.')
subprocess.run([sys.executable,'scripts/import-schools.py'],check=True)
