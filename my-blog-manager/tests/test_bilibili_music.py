import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from cms_core.api import music


class FakeYoutubeDL:
    def __init__(self, options):
        self.options = options

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def extract_info(self, url, download):
        output_path = Path(self.options["outtmpl"].replace("%(ext)s", "m4a"))
        output_path.write_bytes(b"test audio")
        return {
            "uploader": "测试 UP 主",
            "thumbnail": "//example.com/cover.jpg",
        }


class BilibiliMusicTests(unittest.TestCase):
    def test_rejects_non_bilibili_url(self):
        payload = music.BilibiliImportRequest(
            url="https://example.com/video/1",
            name="测试歌曲",
        )
        with self.assertRaises(HTTPException) as context:
            music.import_bilibili_music(payload)
        self.assertEqual(context.exception.status_code, 400)

    def test_import_and_delete_audio(self):
        fake_module = types.SimpleNamespace(YoutubeDL=FakeYoutubeDL)
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            data_file = root / "data" / "bilibili_music.json"
            output_dir = root / "public" / "music"
            data_file.parent.mkdir(parents=True)
            output_dir.mkdir(parents=True)
            data_file.write_text("[]\n", encoding="utf-8")

            with (
                patch.object(music, "MUSIC_DATA_FILE", data_file),
                patch.object(music, "MUSIC_OUTPUT_DIR", output_dir),
                patch.dict(sys.modules, {"yt_dlp": fake_module}),
            ):
                result = music.import_bilibili_music(
                    music.BilibiliImportRequest(
                        url="https://www.bilibili.com/video/BV1test",
                        name="  自定义名称  ",
                    )
                )

                song = result["song"]
                self.assertEqual(song["name"], "自定义名称")
                self.assertEqual(song["lrc"], "无")
                self.assertEqual(song["artist"], "测试 UP 主")
                self.assertEqual(song["cover"], "https://example.com/cover.jpg")
                self.assertTrue((output_dir / Path(song["url"]).name).exists())

                audio_response = music.play_bilibili_music(song["id"])
                self.assertEqual(Path(audio_response.path), output_dir / Path(song["url"]).name)

                delete_result = music.delete_bilibili_music(song["id"])
                self.assertEqual(delete_result["songs"], [])
                self.assertFalse((output_dir / Path(song["url"]).name).exists())


if __name__ == "__main__":
    unittest.main()
