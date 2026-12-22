import fs from "node:fs";
import path from "node:path";

const OUTPUT_PATH = path.resolve("draws.json");
const API_URL = (round) =>
  `https://www.dhlottery.co.kr/common.do?method=getLottoNumber&drwNo=${round}`;

function loadExisting() {
  if (!fs.existsSync(OUTPUT_PATH)) return [];
  const raw = fs.readFileSync(OUTPUT_PATH, "utf-8").trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function isValidApiData(d) {
  if (!d || d.returnValue !== "success") return false;
  const nums = [d.drwtNo1, d.drwtNo2, d.drwtNo3, d.drwtNo4, d.drwtNo5, d.drwtNo6];
  if (nums.some((n) => typeof n !== "number" || n < 1 || n > 45)) return false;
  if (new Set(nums).size !== 6) return false;
  return true;
}

async function fetchRound(round) {
  const res = await fetch(API_URL(round), {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; LottoStatsBot/1.0)",
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!isValidApiData(data)) return null;

  return {
    round: data.drwNo,
    date: data.drwNoDate,
    nums: [
      data.drwtNo1,
      data.drwtNo2,
      data.drwtNo3,
      data.drwtNo4,
      data.drwtNo5,
      data.drwtNo6,
    ].sort((a, b) => a - b),
    bonus: data.bnusNo,
  };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const existing = loadExisting();
  const map = new Map(existing.map((d) => [d.round, d]));
  const startRound = existing.length
    ? Math.max(...existing.map((d) => d.round)) + 1
    : 1;

  console.log(`수집 시작: ${startRound}회차부터 확인...`);

  let round = startRound;
  let added = 0;

  while (true) {
    try {
      const entry = await fetchRound(round);
      if (!entry) {
        console.log(`${round}회차 미발표 또는 응답 종료. 수집 완료.`);
        break;
      }
      map.set(entry.round, entry);
      added++;
      if (added % 50 === 0) {
        console.log(`${entry.round}회차까지 수집됨 (누적 ${map.size}개)`);
      }
      round++;
      await sleep(100);
    } catch (err) {
      console.error(`${round}회차 요청 실패:`, err.message);
      break;
    }
  }

  if (added === 0 && existing.length > 0) {
    console.log("새로 추가된 회차가 없습니다.");
    return;
  }

  const sorted = Array.from(map.values()).sort((a, b) => b.round - a.round);
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(sorted, null, 2), "utf-8");
  console.log(`저장 완료: ${OUTPUT_PATH} (총 ${sorted.length}회차, 신규 ${added}건)`);
}

main();
