# Rebuilds data/places.tsv.gz from GeoNames (CC BY 4.0). pip install geonamescache; run from the repo root.
import geonamescache as g,unicodedata,gzip
IN={'01':'Andaman and Nicobar','02':'Andhra Pradesh','03':'Assam','05':'Chandigarh','07':'Delhi','09':'Gujarat','10':'Haryana','11':'Himachal Pradesh','12':'Jammu and Kashmir','13':'Kerala','14':'Lakshadweep','16':'Maharashtra','17':'Manipur','18':'Meghalaya','19':'Karnataka','20':'Nagaland','21':'Odisha','22':'Puducherry','23':'Punjab','24':'Rajasthan','25':'Tamil Nadu','26':'Tripura','28':'West Bengal','29':'Sikkim','30':'Arunachal Pradesh','31':'Mizoram','33':'Goa','34':'Bihar','35':'Madhya Pradesh','36':'Uttar Pradesh','37':'Chhattisgarh','38':'Jharkhand','39':'Uttarakhand','40':'Telangana','41':'Ladakh','52':'Dadra and Nagar Haveli and Daman and Diu'}
G=g.GeonamesCache(min_city_population=1000)
C=G.get_countries();U=G.get_us_states()
fold=lambda s:unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().strip()
rows=[]
for c in G.get_cities().values():
    cc=c['countrycode'];adm=IN.get(c['admin1code'],'') if cc=='IN' else (U.get(c['admin1code'],{}).get('name','') if cc=='US' else '')
    if not c['timezone']: continue
    alts=[]
    for a in c['alternatenames']:
        if all(ord(x)<0x250 for x in a):
            f=fold(a)
            if len(f)>2 and f!=fold(c['name']) and f not in alts: alts.append(f)
    hindi=[a for a in c['alternatenames'] if cc=='IN' and any(0x900<=ord(x)<0x980 for x in a)][:2]
    rows.append((c['population'],'\t'.join([c['name'],adm,C[cc]['name'] if cc in C else cc,f"{c['latitude']:.5f}",f"{c['longitude']:.5f}",c['timezone'],'|'.join(alts[:10 if cc=='IN' else 3]+hindi)])))
rows.sort(key=lambda r:-r[0])
import os;os.makedirs('kundli-app/data',exist_ok=True)
with gzip.GzipFile('kundli-app/data/places.tsv.gz','wb',9,mtime=0) as f:f.write('\n'.join(r[1] for r in rows).encode())
print(len(rows))
