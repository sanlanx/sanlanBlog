import json
import os
import re
import threading
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import requests
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

router = APIRouter()

CURRENT_API_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = CURRENT_API_DIR.parent.parent
MUSIC_DATA_FILE = PROJECT_ROOT / "data" / "bilibili_music.json"
MUSIC_OUTPUT_DIR = PROJECT_ROOT / "public" / "music"
_music_data_lock = threading.Lock()


class BilibiliImportRequest(BaseModel):
    url: str
    name: str


def _is_bilibili_url(url: str) -> bool:
    try:
        parsed = urlparse(url.strip())
        hostname = (parsed.hostname or "").lower()
        return (
            parsed.scheme in {"http", "https"}
            and (
                hostname == "bilibili.com"
                or hostname.endswith(".bilibili.com")
                or hostname == "b23.tv"
                or hostname.endswith(".b23.tv")
            )
        )
    except ValueError:
        return False


def _clean_song_name(name: str) -> str:
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="请填写音频名称")
    if len(cleaned) > 100:
        raise HTTPException(status_code=400, detail="音频名称不能超过 100 个字符")
    return cleaned


def _read_bilibili_songs() -> list[dict[str, Any]]:
    if not MUSIC_DATA_FILE.exists():
        return []
    try:
        data = json.loads(MUSIC_DATA_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail=f"读取 Bilibili 音乐清单失败: {exc}") from exc


def _write_bilibili_songs(songs: list[dict[str, Any]]) -> None:
    MUSIC_DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    temp_file = MUSIC_DATA_FILE.with_suffix(".json.tmp")
    temp_file.write_text(
        json.dumps(songs, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(temp_file, MUSIC_DATA_FILE)


@router.get("/query/{song_id}")
def query_netease_music(song_id: str):
    """通过网易云公开接口查询歌曲详情"""
    print(f"\n[API] 收到查询网易云音乐请求, ID: {song_id}")
    try:
        api_url = f"https://music.163.com/api/song/detail/?id={song_id}&ids=[{song_id}]"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
            "Referer": "https://music.163.com/",
        }
        response = requests.get(api_url, headers=headers, timeout=5)
        print(f"[API] 网易云响应状态码: {response.status_code}")
        data = response.json()

        if data.get("songs"):
            song = data["songs"][0]
            return {
                "success": True,
                "data": {
                    "id": song_id,
                    "name": song["name"],
                    "artist": song["artists"][0]["name"],
                    "album": song["album"]["name"],
                    "cover": song["album"]["picUrl"],
                },
            }
        return {"success": False, "message": "未找到该歌曲，可能是 VIP 歌曲或 ID 错误"}
    except Exception as exc:
        print(f"[API] 网易云接口请求失败: {exc}")
        return {"success": False, "message": f"后端请求失败: {exc}"}


@router.get("/bilibili")
def list_bilibili_music():
    return {"success": True, "songs": _read_bilibili_songs()}


@router.post("/bilibili/import")
def import_bilibili_music(payload: BilibiliImportRequest):
    source_url = payload.url.strip()
    song_name = _clean_song_name(payload.name)
    if not _is_bilibili_url(source_url):
        raise HTTPException(status_code=400, detail="请输入有效的 Bilibili 视频链接")

    try:
        import yt_dlp
    except ImportError as exc:
        raise HTTPException(
            status_code=500,
            detail="缺少 yt-dlp，请重新运行 run_me.py 自动安装依赖",
        ) from exc

    music_id = f"bilibili-{uuid.uuid4().hex[:12]}"
    MUSIC_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_template = str(MUSIC_OUTPUT_DIR / f"{music_id}.%(ext)s")
    options = {
        "format": "bestaudio[ext=m4a]/bestaudio[ext=mp3]/bestaudio",
        "outtmpl": output_template,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "socket_timeout": 20,
        "retries": 3,
        "http_headers": {
            "Referer": "https://www.bilibili.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        },
    }

    try:
        with yt_dlp.YoutubeDL(options) as downloader:
            info = downloader.extract_info(source_url, download=True)
    except Exception as exc:
        for partial_file in MUSIC_OUTPUT_DIR.glob(f"{music_id}.*"):
            partial_file.unlink(missing_ok=True)
        raise HTTPException(status_code=502, detail=f"Bilibili 音频下载失败: {exc}") from exc

    downloaded_files = [
        path for path in MUSIC_OUTPUT_DIR.glob(f"{music_id}.*")
        if path.is_file() and not path.name.endswith((".part", ".ytdl"))
    ]
    if not downloaded_files:
        raise HTTPException(status_code=500, detail="下载已完成，但没有找到音频文件")

    audio_file = max(downloaded_files, key=lambda path: path.stat().st_size)
    thumbnail = str(info.get("thumbnail") or "")
    if thumbnail.startswith("//"):
        thumbnail = f"https:{thumbnail}"

    song = {
        "id": music_id,
        "name": song_name,
        "artist": str(info.get("uploader") or "Bilibili"),
        "cover": thumbnail,
        "url": f"/music/{audio_file.name}",
        "lrc": "无",
        "sourceUrl": source_url,
    }

    try:
        with _music_data_lock:
            songs = _read_bilibili_songs()
            songs.append(song)
            _write_bilibili_songs(songs)
    except Exception:
        audio_file.unlink(missing_ok=True)
        raise

    return {"success": True, "song": song, "songs": songs}


@router.get("/bilibili/{music_id}/audio")
def play_bilibili_music(music_id: str):
    song = next(
        (item for item in _read_bilibili_songs() if item.get("id") == music_id),
        None,
    )
    if song is None:
        raise HTTPException(status_code=404, detail="未找到这首 Bilibili 音乐")

    filename = Path(str(song.get("url", ""))).name
    audio_file = MUSIC_OUTPUT_DIR / filename
    if not filename.startswith("bilibili-") or not audio_file.is_file():
        raise HTTPException(status_code=404, detail="音频文件不存在")
    return FileResponse(audio_file)


@router.delete("/bilibili/{music_id}")
def delete_bilibili_music(music_id: str):
    with _music_data_lock:
        songs = _read_bilibili_songs()
        song = next((item for item in songs if item.get("id") == music_id), None)
        if song is None:
            raise HTTPException(status_code=404, detail="未找到这首 Bilibili 音乐")

        remaining = [item for item in songs if item.get("id") != music_id]
        _write_bilibili_songs(remaining)

        filename = Path(str(song.get("url", ""))).name
        if filename and filename.startswith("bilibili-"):
            (MUSIC_OUTPUT_DIR / filename).unlink(missing_ok=True)

    return {"success": True, "songs": remaining}
