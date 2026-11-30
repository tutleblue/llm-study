-- 학습 진도. id = 동기화 키의 SHA-256(hex). 키 원문은 서버에 저장하지 않는다.
CREATE TABLE IF NOT EXISTS progress (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  rev INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
