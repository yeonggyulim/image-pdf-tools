import { useState } from 'react'
import MosaicTab from './tabs/MosaicTab'
import CompressTab from './tabs/CompressTab'
import ConvertTab from './tabs/ConvertTab'
import PdfTab from './tabs/PdfTab'

type TabId = 'mosaic' | 'compress' | 'convert' | 'pdf'

const TABS: Array<{ id: TabId; icon: string; label: string; short: string }> = [
  { id: 'mosaic', icon: '🖌️', label: '사진 모자이크', short: '모자이크' },
  { id: 'compress', icon: '🗜️', label: '용량 줄이기', short: '압축' },
  { id: 'convert', icon: '🔄', label: '포맷 변환', short: '변환' },
  { id: 'pdf', icon: '📄', label: 'PDF 합치기', short: 'PDF' },
]

const FAQ = [
  {
    q: '사진이 서버로 전송되나요?',
    a: '아니요. 모든 처리는 지금 보고 있는 브라우저 안에서만 이루어집니다. 사진은 물론 파일 이름조차 서버로 보내지 않아요. 인터넷을 끊어도 이미 선택한 사진은 계속 편집·저장할 수 있습니다.',
  },
  {
    q: '모자이크는 어떻게 칠하나요?',
    a: '사진을 올린 뒤 브러시를 고르고 가릴 부분을 손가락(또는 마우스)으로 문지르면 됩니다. 번호판이나 서류처럼 넓은 영역은 ‘박스’ 도구로 드래그해서 한 번에 덮는 편이 깔끔합니다. 잘못 칠했으면 ‘되돌리기’를 누르세요.',
  },
  {
    q: '모자이크를 하면 화질이 떨어지나요?',
    a: '가린 부분만 흐려지고 나머지는 원본 그대로입니다. 저장은 원본 해상도로 하기 때문에 인쇄하거나 크게 봐도 깨지지 않습니다. 단, 가린 영역은 픽셀 정보가 지워지므로 원본 복구는 불가능합니다.',
  },
  {
    q: '이미지 용량은 얼마나 줄어드나요?',
    a: '보통 스마트폰 사진(3~8MB)을 품질 80%·최대 1920px로 저장하면 300~800KB 수준까지 줄어 70~90% 절감됩니다. 사진마다 차이가 있으니 결과 목록에서 원본 대비 절감률을 확인하고, 필요하면 품질 슬라이더를 다시 조절하세요.',
  },
  {
    q: 'WebP는 어디에 쓰나요?',
    a: '같은 화질에서 JPG보다 25~35% 가벼운 형식이라 웹·블로그·쇼핑몰 업로드에 유리합니다. 최근 브라우저와 카카오톡·인스타그램은 모두 지원하지만, 일부 구형 프로그램은 열지 못하니 상대방이 JPG만 여는 환경이면 JPG로 변환하세요.',
  },
  {
    q: '아이폰 HEIC 사진도 되나요?',
    a: '브라우저가 HEIC를 직접 읽지 못하면 목록에 추가되지 않습니다. 아이폰 설정 > 카메라 > 포맷을 ‘높은 호환성’으로 바꾸면 JPG로 찍히고, 기존 HEIC 사진은 아이폰 공유 시트에서 JPG로 변환해 저장한 뒤 올려 주세요.',
  },
  {
    q: 'PDF 페이지 순서를 바꿀 수 있나요?',
    a: '네. 사진을 올린 뒤 목록의 ↑ ↓ 버튼으로 순서를 조정하면 그 순서대로 페이지가 만들어집니다. A4 세로 맞춤은 남는 여백이 생기고, 이미지 원본 크기는 사진 비율 그대로 한 장씩 들어갑니다.',
  },
  {
    q: '파일 개수나 용량 제한이 있나요?',
    a: '서버를 쓰지 않아 횟수 제한은 없습니다. 다만 한 번에 너무 많은(수십 장 이상) 고해상도 사진을 올리면 기기 메모리 사정에 따라 느려질 수 있으니 10~20장씩 나눠 처리하는 편이 안전합니다.',
  },
]

export default function App() {
  const [active, setActive] = useState<TabId>('mosaic')

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-badge">🔒 100% 브라우저 내 처리 · 서버 전송 없음</div>
        <h1>
          이미지·PDF <span className="hero-accent">도구 모음</span>
        </h1>
        <p className="hero-sub">
          사진 모자이크부터 용량 줄이기, WebP/JPG/PNG 변환, 여러 장을 한 번에 PDF로 — 설치 없이 지금 바로.
        </p>
      </header>

      <nav className="tabs" role="tablist" aria-label="도구 선택">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            className={`tab${active === tab.id ? ' on' : ''}`}
            onClick={() => setActive(tab.id)}
          >
            <span className="tab-icon" aria-hidden="true">
              {tab.icon}
            </span>
            <span className="tab-label-full">{tab.label}</span>
            <span className="tab-label-short" aria-hidden="true">{tab.short}</span>
          </button>
        ))}
      </nav>

      <main className="content">
        <div hidden={active !== 'mosaic'}>
          <MosaicTab />
        </div>
        <div hidden={active !== 'compress'}>
          <CompressTab />
        </div>
        <div hidden={active !== 'convert'}>
          <ConvertTab />
        </div>
        <div hidden={active !== 'pdf'}>
          <PdfTab />
        </div>
      </main>

      <section className="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">자주 묻는 질문</h2>
        <p className="faq-lead">
          이미지 모자이크·압축·포맷 변환·PDF 변환을 하면서 가장 많이 받는 질문을 모았습니다.
        </p>
        <div className="faq-list">
          {FAQ.map((entry) => (
            <details key={entry.q} className="faq-item">
              <summary>{entry.q}</summary>
              <p>{entry.a}</p>
            </details>
          ))}
        </div>

        <div className="privacy-note">
          <h3>개인정보 안전 안내</h3>
          <p>
            이 사이트는 사진을 업로드받는 서버가 아예 없습니다. 모든 이미지 처리(모자이크 연산, 압축, 형식 변환, PDF
            생성)는 방문자의 브라우저 메모리 안에서만 실행되고, 탭을 닫으면 즉시 사라집니다. 얼굴·신분증·번호판이 담긴
            사진도 안심하고 처리하세요.
          </p>
        </div>
      </section>

      <footer className="footer">
        <p>이미지·PDF 도구 모음 · 모든 처리는 브라우저에서 · 즐겨찾기에 추가해 두고 쓰세요</p>
      </footer>
    </div>
  )
}
