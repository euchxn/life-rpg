# 화면 글자를 번역 가능한 꼴로 바꾸고(transform), 번역이 필요한 글자를 모은다(keys).
#   python tools/i18n_keys.py transform js/ui.js   → 한글이 든 `...${x}...` 를 T('...{0}...', x) 로 바꾼다
#   python tools/i18n_keys.py keys js/ui.js ...     → 한글이 든 글자열을 한 줄에 하나씩 JSON으로 출력
import io, json, re, sys

HANGUL = re.compile('[\uac00-\ud7a3]')

def scan(src, on_string, on_template):
    """src를 훑으며 문자열·템플릿을 콜백으로 넘기고, 콜백이 돌려준 글자로 바꾼 결과를 돌려준다."""
    out = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        two = src[i:i + 2]
        if two == '//':
            j = src.find('\n', i)
            j = n if j < 0 else j
            out.append(src[i:j]); i = j
        elif two == '/*':
            j = src.find('*/', i) + 2
            out.append(src[i:j]); i = j
        elif c in '\'"':
            j = i + 1
            while src[j] != c:
                j += 2 if src[j] == '\\' else 1
            out.append(on_string(src[i:j + 1])); i = j + 1
        elif c == '`':
            j, parts = template(src, i)
            out.append(on_template(parts, src[i:j])); i = j
        else:
            out.append(c); i += 1
    return ''.join(out)

def template(src, i):
    """i는 여는 `. (끝 다음 위치, [('s', 글자) | ('e', 식)])를 돌려준다."""
    parts, buf, j = [], [], i + 1
    while src[j] != '`':
        if src[j] == '\\':
            buf.append(src[j:j + 2]); j += 2
        elif src[j:j + 2] == '${':
            parts.append(('s', ''.join(buf))); buf = []
            k, depth = j + 2, 1
            while depth:
                ch = src[k]
                if ch == '`':
                    k, _ = template(src, k); continue
                if ch in '\'"':
                    k += 1
                    while src[k] != ch:
                        k += 2 if src[k] == '\\' else 1
                elif ch == '{': depth += 1
                elif ch == '}': depth -= 1
                k += 1
            parts.append(('e', src[j + 2:k - 1])); j = k
        else:
            buf.append(src[j]); j += 1
    parts.append(('s', ''.join(buf)))
    return j + 1, parts

def transform(src):
    def on_template(parts, raw):
        if not any(k == 's' and HANGUL.search(v) for k, v in parts):
            # 한글이 없으면 그대로 두되, 안쪽 식은 바꾼다
            return '`' + ''.join(v if k == 's' else '${' + transform(v) + '}' for k, v in parts) + '`'
        key, args = [], []
        for k, v in parts:
            if k == 's':
                key.append(v.replace("\\`", '`').replace("'", "\\'").replace('\n', '\\n'))
            else:
                key.append('{%d}' % len(args)); args.append(transform(v))
        return "T('" + ''.join(key) + "'" + ''.join(', ' + a for a in args) + ')'
    return scan(src, lambda s: s, on_template)

def keys(src):
    found = []
    def on_string(s):
        if HANGUL.search(s):
            found.append(eval('"' + s[1:-1].replace('"', '\\"').replace("\\'", "'") + '"') if s[0] == "'" else eval(s))
        return s
    def on_template(parts, raw):
        for k, v in parts:
            if k == 'e': scan(v, on_string, on_template)
            elif HANGUL.search(v): found.append('!!TEMPLATE!! ' + v)
        return raw
    scan(src, on_string, on_template)
    return found

if __name__ == '__main__':
    mode, files = sys.argv[1], sys.argv[2:]
    if mode == 'transform':
        for f in files:
            s = io.open(f, encoding='utf-8').read()
            io.open(f, 'w', encoding='utf-8', newline='\n').write(transform(s))
    else:
        seen = []
        for f in files:
            for k in keys(io.open(f, encoding='utf-8').read()):
                if k not in seen: seen.append(k)
        sys.stdout.reconfigure(encoding='utf-8')
        for k in seen: print(json.dumps(k, ensure_ascii=False))
