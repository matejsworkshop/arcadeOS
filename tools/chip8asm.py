import sys, re
def reg(t):
    t=t.lower().strip(',');assert re.fullmatch(r'v[0-9a-f]',t),t;return int(t[1],16)
def isreg(t): return re.fullmatch(r'v[0-9a-f]',t.lower().strip(','))
def assemble(src):
    lines=[]
    for l in src.splitlines():
        l=l.split(';')[0].strip()
        if l: lines.append(l)
    labels={};pc=0x200;items=[]
    for l in lines:
        if l.endswith(':'): labels[l[:-1]]=pc;continue
        toks=l.replace(',',' ').split()
        items.append(toks);pc+= len(toks)-1 if toks[0]=='db' else 2
    def num(t):
        if t in labels: return labels[t]
        return int(t,0)
    out=bytearray()
    for t in items:
        op=t[0].lower();a=t[1:]
        if op=='db': out+=bytes(num(x) for x in a);continue
        w=None
        if op=='cls': w=0x00E0
        elif op=='ret': w=0x00EE
        elif op=='jp': w=0x1000|num(a[0])
        elif op=='call': w=0x2000|num(a[0])
        elif op in('se','sne'):
            x=reg(a[0])
            if isreg(a[1]): w=(0x5000 if op=='se' else 0x9000)|x<<8|reg(a[1])<<4
            else: w=(0x3000 if op=='se' else 0x4000)|x<<8|(num(a[1])&0xff)
        elif op=='ld':
            d,s=a[0].lower(),a[1].lower()
            if d=='i': w=0xA000|num(a[1])
            elif d=='dt': w=0xF015|reg(s)<<8
            elif d=='st': w=0xF018|reg(s)<<8
            elif d=='f': w=0xF029|reg(s)<<8
            elif d=='b': w=0xF033|reg(s)<<8
            elif d=='[i]': w=0xF055|reg(s)<<8
            elif s=='[i]': w=0xF065|reg(d)<<8
            elif s=='dt': w=0xF007|reg(d)<<8
            elif s=='k': w=0xF00A|reg(d)<<8
            elif isreg(s): w=0x8000|reg(d)<<8|reg(s)<<4
            else: w=0x6000|reg(d)<<8|(num(s)&0xff)
        elif op=='add':
            if a[0].lower()=='i': w=0xF01E|reg(a[1])<<8
            elif isreg(a[1]): w=0x8004|reg(a[0])<<8|reg(a[1])<<4
            else: w=0x7000|reg(a[0])<<8|(num(a[1])&0xff)
        elif op=='sub': w=0x8005|reg(a[0])<<8|reg(a[1])<<4
        elif op=='and': w=0x8002|reg(a[0])<<8|reg(a[1])<<4
        elif op=='rnd': w=0xC000|reg(a[0])<<8|(num(a[1])&0xff)
        elif op=='drw': w=0xD000|reg(a[0])<<8|reg(a[1])<<4|(num(a[2])&0xf)
        elif op=='skp': w=0xE09E|reg(a[0])<<8
        elif op=='sknp': w=0xE0A1|reg(a[0])<<8
        else: raise Exception('bad op '+op)
        out+=bytes([w>>8,w&0xff])
    return out
open(sys.argv[2],'wb').write(assemble(open(sys.argv[1]).read()))
