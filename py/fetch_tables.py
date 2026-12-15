import requests
import json
import os
import configparser
import time
from urllib.parse import urljoin
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry


def resolve_data_url(item, session):
    """entry.url が古いスナップショット(GAS /echo?user_content_key=...)に
    固定されて陳腐化するのを防ぐため、entry に header_url が指定されていれば
    毎回そこから data_url を読み直す。失敗時は元の url にフォールバック。

    header.json は beatoraja 表と同じ形式: {"name","symbol","data_url"}。
    data_url が相対なら header_url を base に urljoin する。"""
    header_url = item.get("header_url")
    fallback_url = item.get("url")
    if not header_url:
        return fallback_url
    try:
        resp = session.get(header_url, timeout=(15, 30))
        resp.raise_for_status()
        header = resp.json()
        data_url = header.get("data_url")
        if not data_url:
            print(f"警告: {header_url} に data_url が無い。url にフォールバック。")
            return fallback_url
        resolved = urljoin(header_url, data_url)
        if resolved != fallback_url:
            print(f"情報: header_url 経由で data_url を更新: {resolved[:100]}...")
        return resolved
    except Exception as e:
        print(f"警告: header_url 解決失敗 ({header_url}): {e}。url にフォールバック。")
        return fallback_url

def load_json_data(json_file_path):
    """JSONファイルを読み込む。"""
    try:
        with open(json_file_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        print(f"エラー: JSONファイルが見つかりません: {json_file_path}")
        return None
    except json.JSONDecodeError as e:
        print(f"エラー: JSONファイルのデコードエラー: {e}。ファイルが有効なJSON形式か確認してください。")
        return None
    except Exception as e:
        print(f"エラー: JSONファイルの読み込みで予期せぬエラーが発生しました: {e}")
        return None

def create_session_with_retries():
    """リトライ機能付きのセッションを作成する。"""
    session = requests.Session()

    # リトライ戦略を設定
    retry_strategy = Retry(
        total=3,  # 最大3回リトライ
        backoff_factor=1,  # リトライ間隔: 1秒, 2秒, 4秒
        status_forcelist=[429, 500, 502, 503, 504],  # リトライ対象のHTTPステータス
        allowed_methods=["GET"]  # GETリクエストのみリトライ
    )

    adapter = HTTPAdapter(max_retries=retry_strategy)
    session.mount("http://", adapter)
    session.mount("https://", adapter)

    return session

def download_and_save_json(item, difficulty_table_dir, session=None):
    """URLからJSONをダウンロードして保存する。"""
    internalFileName = item.get("internalFileName")
    shortName = item.get("shortName") # shortNameを取得

    if not internalFileName or not item.get("url"):
        print(f"エラー: internalFileNameまたはurlが不足しています: {item}")
        return

    if not shortName:
        print(f"警告: shortNameが不足しています: {item}。空文字列として処理します。")
        shortName = "" # shortNameがなくても処理を続行

    # セッションが渡されていない場合は新規作成
    if session is None:
        session = create_session_with_retries()

    # header_url があれば毎回そこから最新 data_url を解決する
    url = resolve_data_url(item, session)

    try:
        # タイムアウト: 接続30秒、読み取り60秒
        response = session.get(url, timeout=(30, 60))
        response.raise_for_status()

        file_name = f"{internalFileName}.json"
        file_path = os.path.join(difficulty_table_dir, file_name)

        json_data_from_url = response.json()

        # "url_diff" が "同梱譜面" の場合は空文字列に置き換え
        json_data_from_url = replace_bundled_url_diff(json_data_from_url)

        # excludeLevels に指定されたレベルの楽曲を取り除く
        json_data_from_url = exclude_levels(json_data_from_url, item.get("excludeLevels"))

        # URLベースで判定（stellabms.xyzドメインかどうか）
        if url.startswith("https://stellabms.xyz/"):
            # stellabms.xyzの場合、internalFileNameに応じてsite_urlのプレフィックスを設定
            json_data_from_url = add_site_url_to_json(json_data_from_url, "https://stellabms.xyz/song/", "id")
        else:
            # それ以外のドメインは stellabms IR のチャートページを使用
            json_data_from_url = add_site_url_to_json(json_data_from_url,
                                                      "https://ir.stellabms.xyz/charts/",
                                                      "md5")

        # JSONデータの構造を変更
        new_json_data = {
            "shortName": shortName,
            "songs": json_data_from_url # 元のデータをsongsキーの下に格納
        }

        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(new_json_data, f, indent=4, ensure_ascii=False)
        print(f"{url} のJSONデータを {file_name} に保存しました。")

    except requests.exceptions.RequestException as e:
        print(f"エラー: {url}へのアクセスでエラーが発生しました: {e}")
    except json.JSONDecodeError as e:
        print(f"エラー: {url}から取得したデータは有効なJSONではありません: {e}。URLが正しいか、レスポンスの内容を確認してください。")
    except Exception as e:
        print(f"エラー: 予期せぬエラーが発生しました: {e}")

def replace_bundled_url_diff(json_data):
    """
    JSONデータ内の "url_diff" が "同梱譜面" の場合、空文字列に置き換える。

    Args:
        json_data (list or dict): JSONデータ。

    Returns:
        list or dict: 処理後のJSONデータ。
    """
    if isinstance(json_data, list):
        for item in json_data:
            if isinstance(item, dict) and item.get("url_diff") == "同梱譜面":
                item["url_diff"] = ""
    elif isinstance(json_data, dict):
        if json_data.get("url_diff") == "同梱譜面":
            json_data["url_diff"] = ""
    return json_data


def exclude_levels(json_data, levels_to_exclude):
    """
    level が levels_to_exclude に含まれる楽曲をリストから取り除く。
    表の一部レベル（下書きなど）を取り込まないための設定（difficulty_tables.json の excludeLevels）。

    Args:
        json_data (list or dict): JSONデータ。
        levels_to_exclude (list or None): 除外するレベルのリスト。

    Returns:
        list or dict: 処理後のJSONデータ。
    """
    if not levels_to_exclude or not isinstance(json_data, list):
        return json_data
    excluded = set(levels_to_exclude)
    return [song for song in json_data
            if not (isinstance(song, dict) and song.get("level") in excluded)]


def add_site_url_to_json(json_data, prefix, key):
    """
    受け取ったJSONデータ内の各要素に対して、"key" キーが存在する場合、
    その値を使用して "site_url" キーと値を新たに追加します。

    Args:
        json_data (list or dict): requests.get().json() で取得したJSONデータ。
        prefix (str): "site_url" のプレフィックス文字列。

    Returns:
        list or dict: "site_url" が追加されたJSONデータ。
    """
    if isinstance(json_data, list):
        updated_data = []
        for item in json_data:
            if isinstance(item, dict) and key in item:
                item["site_url"] = f"{prefix}{item[key]}"
            updated_data.append(item)
        return updated_data
    elif isinstance(json_data, dict):
        if key in json_data:
            json_data["site_url"] = f"{prefix}{json_data[key]}"
        return json_data
    else:
        return json_data  # JSONデータでない場合はそのまま返す


def main():
    """メイン関数。"""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)


    difficulty_table_dir = os.path.join(project_root, "raw_difficulty_table_data")

    data = load_json_data(os.path.join(difficulty_table_dir, "difficulty_tables.json"))
    if data is None:
        return

    # リトライ機能付きセッションを作成（全ダウンロードで共有）
    session = create_session_with_retries()

    for item in data:
        download_and_save_json(item, difficulty_table_dir, session)
        # サーバー負荷軽減のため、リクエスト間に短い待機時間を追加
        time.sleep(0.5)

if __name__ == "__main__":
    main()