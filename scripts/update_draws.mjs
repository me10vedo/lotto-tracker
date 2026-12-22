import fs from "node:fs";
import path from "node:path";

const OUTPUT_PATH = path.resolve("draws.json");

function loadExisting() {
  if (!fs.existsSync(OUTPUT_PATH)) return [];
  const raw = fs.readFileSync(OUTPUT_PATH, "utf-8").trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function isValidNums(nums) {
  if (!Array.isArray(nums) || nums.length !== 6) return false;
  if (nums.some((n) => typeof n !== "number" || n < 1 || n > 45)) return false;
  return new Set(nums).size === 6;
}

async function fetchFromApi(round) {
  const url = `https://www.dhlottery.co.kr/common.do?method=getLottoNumber&drwNo=${round}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Accept: "application/json, text/plain, */*",
      Referer: "https://www.dhlottery.co.kr/",
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`API HTTP ${res.status} (${text.slice(0, 80)})`);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`API JSON 파싱 실패 (${text.slice(0, 80).replace(/\s+/g, " ")})`);
  }
  if (data.returnValue !== "success") return null;
  const nums = [data.drwtNo1, data.drwtNo2, data.drwtNo3, data.drwtNo4, data.drwtNo5, data.drwtNo6]
    .map(Number)
    .sort((a, b) => a - b);
  if (!isValidNums(nums)) return null;
  return { round: Number(data.drwNo), date: data.drwNoDate, nums, bonus: Number(data.bnusNo) };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const existing = loadExisting();
  const map = new Map(existing.map((d) => [d.round, d]));
  const startRound = existing.length ? Math.max(...existing.map((d) => d.round)) + 1 : 1;

  console.log(`수집 시작: ${startRound}회차 (기존 ${existing.length}건)`);

  let round = startRound;
  let added = 0;

  while (true) {
    try {
      const entry = await fetchFromApi(round);
      if (!entry) {
        console.log(`${round}회차 데이터 없음/종료`);
        break;
      }
      map.set(entry.round, entry);
      added++;
      if (added % 100 === 0) console.log(`${entry.round}회차까지 수집 (누적 ${map.size}건)`);
      round++;
      await sleep(100);
    } catch (err) {
      console.error(`${round}회차 오류:`, err.message);
      break;
    }
  }

  if (added === 0) {
    console.log("신규 수집 0건 - 기존 draws.json 유지");
    return;
  }

  const sorted = Array.from(map.values()).sort((a, b) => b.round - a.round);
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(sorted, null, 2), "utf-8");
  console.log(`저장 완료: 총 ${sorted.length}회차 (신규 ${added}건)`);
}

main();
