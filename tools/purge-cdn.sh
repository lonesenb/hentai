#!/usr/bin/env bash
# jsDelivr 对 @main 分支最长缓存 12h，推送后必须 purge，否则 App 取到旧 index.json
set -e
REPO="${1:-DXlaboratory/HentaiPark-Sources-CN}"
curl -s "https://purge.jsdelivr.net/gh/${REPO}@main/index.json" >/dev/null
sleep 6
curl -s "https://cdn.jsdelivr.net/gh/${REPO}@main/index.json" \
  | python3 -c "import json,sys,collections;d=json.load(sys.stdin);print('CDN OK',len(d['sources']),dict(collections.Counter(x.get('type') for x in d['sources'])))"
