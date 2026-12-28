#!/usr/bin/env python3
"""星心会ニュース 平日朝の自動更新（2026-12-29）

現場メモ・Googleチャット書き出し・やり残し一覧・会長のひと動きメモを読み、xAI API で
ほのぼのした「ひとこと号」を作り、/workspace/portal/seishinkai_news.json の先頭に足して
main へコミット＆プッシュする。標準ライブラリのみ。

  python3 tools/update_seishinkai_news.py --dry-run   # 生成して表示するだけ（書き込み・git操作なし）
  python3 tools/update_seishinkai_news.py             # 本日分がなければ生成して公開
"""
import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

PORTAL = Path("/workspace/portal")
NEWS = PORTAL / "seishinkai_news.json"
API_URL = "https://api.x.ai/v1/chat/completions"
MODELS = ["grok-3-mini", "grok-4-fast-non-reasoning", "grok-4-fast", "grok-3", "grok-4"]
JST = datetime.timezone(datetime.timedelta(hours=9))
MAX_ITEMS = 30

SOURCES = [
    # (ラベル, パス, 取り方, 文字数)
    ("レオの現場メモ", Path("/workspace/genba-note/leo.md"), "tail", 3000),
    ("茶夢の現場メモ", Path("/workspace/genba-note/chamu.md"), "tail", 2500),
    ("金斗雲の現場メモ", Path("/workspace/genba-note/kintoun.md"), "tail", 2500),
    ("梁山泊世話人のGoogleチャット", Path("/workspace/chat-notes/梁山泊世話人/{ym}.md"), "tail", 3000),
    ("レオのGoogleチャット", Path("/workspace/chat-notes/レオ/{ym}.md"), "tail", 2000),
    ("やり残し一覧", Path("/workspace/yarinokoshi/list.md"), "both", 3000),
    ("昨日の会長のひと動き", Path("/workspace/notes/chair_topics.md"), "tail", 1500),
]

SYSTEM = """あなたは一般社団法人 星心会の社内報「星心会ニュース」の書き手です。
目的：星心会の職員が法人への帰属意識・一体感を高められるよう、「法人内の他事業所（レオ・梁山泊・茶夢・金斗雲など）のあたたかい動き」と「会長（本部）の最近の動き（入札・トライアル雇用・新しい取り組み等）」を、ほのぼのした温かな調子で3〜5行（1〜2トピック）にまとめます。

絶対に書かないこと：
- 児童・利用者・家族の実名（職員の個人名も出さず、事業所名や役割で書く）
- 体調不良、欠席、個別の支援課題やトラブル
- 退職・休職、入職前の新人の名前
- 金額、行政トラブル、未確定の交渉、社内秘
- 取引先・外部の方や会社の名前、未送信のメールや下書き、時給・手当などお金の話、リンクやURL
資料にない事実は書かない（捏造禁止）。会長の苗字は必ず旧字体の「齊藤」と書く（「斉藤」「齋藤」は使わない）。
2つのトピックのうち、できれば1つは会長（本部）の最近の動き（入札・トライアル雇用・新しい取り組み等）にし、もう1つは他事業所のあたたかい動きにする。資料に会長の動きがなければ、事業所の動きだけでよい。あいさつだけで終わらせない。資料で誰の動きか書かれていないことを会長の動きとして書かない。現場の職員同士のやりとりを会長の行動にすり替えない。「昨日の会長のひと動き」のメモがあれば、会長の動きはそこを最優先にする。メモがなくても、やり残し一覧に入札・トライアル雇用・新しい取り組みがあれば、会長（本部）の動きとして1文入れる。

出力は次のJSONだけにする。説明文やコードフェンスは付けない。
{"title": "短い見出し（20字以内）", "body": "3〜5行のほのぼの本文（行の区切りは\\n）"}"""


def read_part(path: Path, how: str, limit: int) -> str:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    if len(text) <= limit:
        return text
    if how == "tail":
        return text[-limit:]
    half = limit // 2
    return text[:half] + "\n…（中略）…\n" + text[-half:]


def gather(today: datetime.date) -> str:
    ym = today.strftime("%Y-%m")
    parts = []
    for label, path, how, limit in SOURCES:
        p = Path(str(path).replace("{ym}", ym))
        body = read_part(p, how, limit).strip()
        if body:
            parts.append(f"### {label}\n{body}")
    return "\n\n".join(parts)


def call_api(model: str, key: str, user: str) -> str:
    payload = {
        "model": model,
        "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}],
        "temperature": 0.6,
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as res:
        data = json.loads(res.read().decode("utf-8"))
    return data["choices"][0]["message"]["content"] or ""


def parse_article(text: str) -> dict:
    t = text.strip()
    t = re.sub(r"^```(?:json)?\s*", "", t)
    t = re.sub(r"\s*```$", "", t)
    start, end = t.find("{"), t.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("JSONが見つかりません")
    obj = json.loads(t[start:end + 1])
    title = str(obj.get("title", "")).strip()
    body = obj.get("body", "")
    if isinstance(body, list):
        body = "\n".join(str(x) for x in body)
    body = str(body).replace("\\n", "\n").strip()
    if not title or not body:
        raise ValueError("title か body が空です")
    title = title.replace("斉藤", "齊藤").replace("齋藤", "齊藤")
    body = body.replace("斉藤", "齊藤").replace("齋藤", "齊藤")
    return {"title": title[:40], "body": body}


def generate(today: datetime.date, model_override: str | None) -> tuple[dict, str]:
    key = os.environ.get("XAI_API_KEY", "").strip()
    if not key:
        raise SystemExit("XAI_API_KEY が設定されていません")
    material = gather(today)
    if not material:
        raise SystemExit("読み込める資料がありませんでした")
    user = (
        f"今日は{today.year}年{today.month}月{today.day}日です。次の資料をもとに、今日の星心会ニュースを1本書いてください。\n"
        "資料の中で新しい日付の出来事を優先してください。\n\n" + material
    )
    models = [model_override] if model_override else MODELS
    errors = []
    for model in models:
        try:
            return parse_article(call_api(model, key, user)), model
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = e.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
            errors.append(f"{model}: HTTP {e.code} {detail}")
            if e.code in (401, 403):
                break
        except Exception as e:  # 応答の形が違う・JSONでない等は次のモデルへ
            errors.append(f"{model}: {type(e).__name__}: {e}")
    raise SystemExit("ニュースを生成できませんでした\n" + "\n".join(errors))


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(PORTAL), *args], check=check, capture_output=True, text=True)


SYNC_SCRIPT = Path("/workspace/genba-note/sync_chamu_kintoun.py")


def sync_chamu_kintoun() -> None:
    """茶夢・金斗雲の現場メモを書き出すスクリプトがあれば1回実行する。失敗しても警告だけ出して続ける。"""
    if not SYNC_SCRIPT.is_file():
        return
    try:
        r = subprocess.run([sys.executable, str(SYNC_SCRIPT)], capture_output=True, text=True, timeout=300)
        if r.returncode != 0:
            msg = (r.stderr or r.stdout or "").strip()[-500:]
            print(f"警告: 茶夢・金斗雲の現場メモ同期が失敗しました（終了コード {r.returncode}）。ニュース生成は続けます。\n{msg}", file=sys.stderr)
    except Exception as e:
        print(f"警告: 茶夢・金斗雲の現場メモ同期を実行できませんでした（{type(e).__name__}: {e}）。ニュース生成は続けます。", file=sys.stderr)


def main() -> int:
    ap = argparse.ArgumentParser(description="星心会ニュースを生成して公開する")
    ap.add_argument("--dry-run", action="store_true", help="生成して表示するだけ")
    ap.add_argument("--model", help="使うモデル名（省略時は grok-3-mini から順に試す）")
    args = ap.parse_args()

    sync_chamu_kintoun()

    now = datetime.datetime.now(JST)
    today = now.date()
    today_s = today.isoformat()

    if not args.dry_run:
        pull = git("pull", "--rebase", "--autostash", check=False)
        if pull.returncode != 0:
            print("git pull --rebase に失敗しました\n" + pull.stderr, file=sys.stderr)
            return 1

    news = json.loads(NEWS.read_text(encoding="utf-8")) if NEWS.exists() else {"items": []}
    items = news.get("items") if isinstance(news.get("items"), list) else []
    if not args.dry_run and any(isinstance(x, dict) and x.get("date") == today_s for x in items):
        print("本日分は公開済み")
        return 0

    article, model = generate(today, args.model)
    entry = {"date": today_s, "title": article["title"], "body": article["body"]}

    if args.dry_run:
        print(f"使用モデル: {model}")
        print(json.dumps(entry, ensure_ascii=False, indent=2))
        return 0

    news["items"] = [entry] + items
    news["items"] = news["items"][:MAX_ITEMS]
    news["updatedAt"] = now.replace(microsecond=0).isoformat()
    NEWS.write_text(json.dumps(news, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    git("add", "--", "seishinkai_news.json")
    commit = git("commit", "-m", f"星心会ニュース更新 {today_s}", "--", "seishinkai_news.json", check=False)
    if commit.returncode != 0:
        print("コミットに失敗しました\n" + commit.stdout + commit.stderr, file=sys.stderr)
        return 1
    push = git("push", "origin", "main", check=False)
    if push.returncode != 0:
        print("プッシュに失敗しました\n" + push.stderr, file=sys.stderr)
        return 1
    print(f"星心会ニュース {today_s} を公開しました（{model}）：{article['title']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
