#!/usr/bin/env python3
"""Turns the locked files back into the readable app. Needs the password.  python3 unlock.py <repo folder> <output folder>"""
import sys,re,unicodedata,json,base64,hashlib,hmac,gzip,pathlib,getpass
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
R,O=map(pathlib.Path,sys.argv[1:3]); sw=(R/'sw.js').read_text(); app=re.search(r'APP = "([^"]+)"',sw)[1]
L=json.loads(re.search(r'L = (\{.*?\})',(R/'index.html').read_text())[1]); d=base64.b64decode
pw=re.sub(r'[\s\-\u2010-\u2015]+','-',unicodedata.normalize('NFKC',getpass.getpass('Password: ') if sys.stdin.isatty() else sys.stdin.readline()).strip().lower())
M=AESGCM(hashlib.pbkdf2_hmac('sha256',pw.encode(),d(L['salt']),L['n'])).decrypt(d(L['iv']),d(L['key']),None)
def get(p):
    i=(app+'/'+p).encode(); b=(R/'d'/(hmac.new(M[32:],i,'sha256').hexdigest()[:32]+'.bin')).read_bytes(); a=AESGCM(M[:32]).decrypt(b[:12],b[12:],i)
    return gzip.decompress(a[1:]) if a[0] else a[1:]
F=json.loads(get('.files'))
for p in F: (O/p).parent.mkdir(parents=True,exist_ok=True); (O/p).write_bytes(get(p))
print(len(F),'files')
