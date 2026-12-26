"""The Studio render's seal (story 10.7), as js/studio.js makes it: X25519, HKDF-SHA-256, AES-256-GCM. Python 3.11+."""
import base64, json, os, struct
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives import serialization

INFO = b'Basic Bodice Block studio v1'
def url64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def from64(s): return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))
def raw(pub): return pub.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)

def _key(priv, peer_raw, salt_a, salt_b):
    shared = priv.exchange(X25519PublicKey.from_public_bytes(peer_raw))
    if shared == bytes(32): raise ValueError('Studio: a bad key.')
    return HKDF(algorithm=SHA256(), length=32, salt=salt_a + salt_b, info=INFO).derive(shared)

def seal(recipient_raw, data, purpose, eph=None, iv=None):
    eph = eph or X25519PrivateKey.generate(); iv = iv or os.urandom(12)
    epk = raw(eph.public_key())
    ct = AESGCM(_key(eph, recipient_raw, epk, recipient_raw)).encrypt(iv, data, b'studio:' + purpose.encode())
    return json.dumps({'v': 1, 'epk': url64(epk), 'iv': url64(iv), 'ct': url64(ct)})

def open_(sealed, priv, purpose):
    o = json.loads(sealed) if isinstance(sealed, (str, bytes)) else sealed
    if o.get('v') != 1: raise ValueError('Studio: not a sealed render.')
    epk, iv = from64(o['epk']), from64(o['iv'])
    if len(epk) != 32 or len(iv) != 12: raise ValueError('Studio: not a sealed render.')
    return AESGCM(_key(priv, epk, epk, raw(priv.public_key()))).decrypt(iv, from64(o['ct']), b'studio:' + purpose.encode())

def unpack_request(b):
    n = struct.unpack('>I', b[:4])[0]; head = json.loads(b[4:4 + n]); at = 4 + n; photos = []
    for size in head['photos']: photos.append(b[at:at + size]); at += size
    return head['look'], from64(head['reply']), photos

def private_from_b64(s): return X25519PrivateKey.from_private_bytes(from64(s))
