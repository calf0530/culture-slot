import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const KEY = process.env.KCISA_KEY
const BASE = 'https://api.kcisa.kr/openapi/CNV_060/request'

const DTYPES = ['연극', '뮤지컬', '오페라', '음악', '콘서트', '국악', '무용', '전시', '기타']

const ROWS = 2000
const MAX_PAGE = 100
const TARGET = 20000
const DELAY = 11000 // API 제한: 10초에 1회. 여유 1초를 더 둔다
const MAX_RETRY = 5

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function parsePeriod(s?: string | null) {
  const m = s?.match(/(\d{8})\s*~\s*(\d{8})/)
  if (!m) return { startDate: null, endDate: null }
  const d = (v: string) =>
      new Date(Date.UTC(Number(v.slice(0, 4)), Number(v.slice(4, 6)) - 1, Number(v.slice(6, 8))))
  return { startDate: d(m[1]), endDate: d(m[2]) }
}

const extractId = (url?: string | null) => url?.match(/pSeq=(\d+)/)?.[1] ?? null

const clean = (v: unknown) => {
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (t.length === 0 || t === '-') return null
  return t
}

function stripHtml(v: unknown) {
  const t = clean(v)
  if (!t) return null
  const plain = t
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return plain.length > 0 ? plain : null
}

async function fetchPage(dtype: string, pageNo: number, attempt = 1): Promise<any[]> {
  const qs = new URLSearchParams({
    serviceKey: KEY!,
    numOfRows: String(ROWS),
    pageNo: String(pageNo),
    dtype,
    title: '',
  })

  const res = await fetch(`${BASE}?${qs}`, { headers: { Accept: 'application/json' } })
  const text = await res.text()

  if (text.trimStart().startsWith('<')) {
    throw new Error('JSON이 아니라 XML이 왔습니다. Accept 헤더를 확인하세요.')
  }

  const json = JSON.parse(text)

  // 레이트 리밋이면 기다렸다가 같은 페이지를 다시 시도
  if (res.status === 429 || /rate limit/i.test(json?.message ?? '')) {
    if (attempt > MAX_RETRY) throw new Error(`레이트 리밋 ${MAX_RETRY}회 재시도 실패`)
    const wait = DELAY * attempt
    console.log(`    제한 걸림. ${wait / 1000}초 대기 후 재시도 (${attempt}/${MAX_RETRY})`)
    await sleep(wait)
    return fetchPage(dtype, pageNo, attempt + 1)
  }

  if (!json?.response) {
    throw new Error(`API 오류: ${JSON.stringify(json).slice(0, 200)}`)
  }

  const code = json.response.header?.resultCode
  if (code && code !== '0000') {
    throw new Error(`API 오류 ${code}: ${json.response.header?.resultMsg}`)
  }

  const raw = json.response.body?.items?.item ?? []
  return Array.isArray(raw) ? raw : [raw]
}

function toRows(items: any[], dtype: string) {
  return items
    .map((it: any) => {
      const url = clean(it.url)
      const externalId = extractId(url)
      if (!externalId) return null

      const rawPeriod = clean(it.eventPeriod) ?? clean(it.period)
      const { startDate, endDate } = parsePeriod(rawPeriod)

      return {
        externalId,
        title: clean(it.title) ?? '(제목 없음)',
        dtype,
        eventSite: clean(it.eventSite),
        startDate,
        endDate,
        rawPeriod,
        contactPoint: clean(it.contactPoint),
        url,
        imageUrl: clean(it.imageObject),
        description: stripHtml(it.description),
      }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
}

async function main() {
  if (!KEY) throw new Error('.env 파일에 KCISA_KEY가 없습니다.')

  const startedAt = Date.now()
  let total = 0
  let calls = 0

  for (const dtype of DTYPES) {
    console.log(`\n[${dtype}] 수집 시작`)

    for (let pageNo = 1; pageNo <= MAX_PAGE; pageNo++) {
      let items: any[]

      try {
        if (calls > 0) await sleep(DELAY)
        items = await fetchPage(dtype, pageNo)
        calls++
      } catch (e: any) {
        // 한 장르가 실패해도 다음 장르는 계속 간다
        console.error(`  [${dtype}] page ${pageNo} 실패: ${e.message}`)
        break
      }

      if (items.length === 0) break

      const result = await prisma.performance.createMany({
        data: toRows(items, dtype),
        skipDuplicates: true,
      })

      total += result.count
      const mins = ((Date.now() - startedAt) / 60000).toFixed(1)
      console.log(
        `  page ${pageNo}: ${items.length}건 조회 / ${result.count}건 신규 ` +
          `(누적 ${total}, ${mins}분 경과)`
      )

      if (items.length < ROWS) break
      if (total >= TARGET) {
        console.log(`\n목표 ${TARGET}건 도달. 중단합니다.`)
        return
      }
    }
  }

  console.log(`\n수집 완료. 총 ${total}건 신규 저장. (${calls}회 호출)`)
}

main()
  .catch((e) => {
    console.error('\n실패:', e.message)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
