# ChatTranslator 1.0.3

Discord Phoenix(macOS · iOS)에서 쓰는 **Sunbird용 채팅 번역 플러그인**입니다.

수신 메시지 번역은 내 화면에만 표시되며 Discord 서버의 원문은 바뀌지 않습니다. 자동 수신·자동 발신은 기본값이 꺼짐이므로 설치 후 원하는 채널이나 전역 설정에서 켜서 사용하세요.

## 설치

### URL 설치 (권장 · macOS / iOS)

Discord의 **사용자 설정 → Sunbird → 플러그인 → URL 설치**에 아래 주소를 입력하고 권한(`gateway`, `http`, `messages`, `discord`)을 허용한 뒤 활성화합니다.

```text
https://raw.githubusercontent.com/oneulddu/sunbird-chat-translator/main/dist/chatTranslator.js
```

### 파일 설치

[dist/chatTranslator.js](dist/chatTranslator.js) 파일을 저장한 뒤 **사용자 설정 → Sunbird → 플러그인 → 파일에서 설치**로 불러옵니다. 파일 이름(`chatTranslator.js`)이 플러그인 ID로 쓰이므로 이름을 바꾸지 마세요.

## 지원 번역 서비스

| 서비스 | 필요 설정 | 비고 |
| --- | --- | --- |
| Google Translate | 없음 | 키 없이 바로 사용 가능 |
| Bing Translator | 없음 | 웹 세션을 공유해 설정한 동시 요청 수까지 병렬 번역 |
| DeepL Free | DeepL API Free 키 | `api-free.deepl.com`, 사용량 조회 및 할당량 소진 시 Google 대체(선택) 지원 |
| DeepL Pro | DeepL API Pro 키 | `api.deepl.com` |
| Azure Translator | 구독 키 (+ 지역/엔드포인트) | 공식 Microsoft/Azure HTTPS 엔드포인트만 허용 |

플러그인 설정에서 서비스와 언어를 고른 뒤 **연결 테스트**로 동작을 확인할 수 있습니다.

## 기본 사용법

- **수신 번역**: 이전 대화는 화면에 보이는 메시지만 최신순으로 자동 번역합니다. 수동 번역은 메시지를 우클릭(iOS는 길게 누르기)해 **번역하기**를 선택하세요.
- **버튼 색상**: 상단과 입력창 모두 기본색은 꺼짐, 초록은 수신, 하늘색은 발신, 보라는 수신·발신, 노랑은 다음 1회 번역입니다.
- **요청 제한**: Bing·Google 번역이 HTTP 429를 반환하면 요청 제한 시간 안에서 잠시 기다렸다가 한 번 재시도합니다.
- **빠른 설정**: 채널 상단 언어 버튼은 현재 채널 수신 자동 번역 켜기/끄기, 메시지 입력창 버튼은 **빠른 설정 및 상태** 화면(채널·서버·전역 설정, 언어 변경, 전체 설정, 캐시 삭제)을 엽니다. 확인된 채널·서버는 ID 대신 이름으로 표시하며, 선택 목록에서 현재 값은 `✓`로 표시합니다.
- **발신 번역**: 채널별 자동 발신 또는 입력창의 **다음 1회 번역 (`1×`)**으로 보낼 메시지를 번역합니다. macOS에서는 미리보기 후 전송 여부를 고를 수 있고, iOS에서는 항상 전송 전 확인 시트가 뜹니다. 미리보기와 번역 실패 창에는 언어 방향과 원문이 함께 표시됩니다.
- **단축키 (macOS)**: `⌘⇧T` 현재 채널 수신 자동 번역 전환 · `⌘⌥T` 다음 1회 번역 전환.

### 슬래시 명령어

| 명령 | 동작 |
| --- | --- |
| `/ct <텍스트>` | 발신 언어로 번역 후 확인해 전송/복사 |
| `/ct toggle` | 현재 채널 수신 자동 번역 전환 |
| `/ct lang` | 현재 채널 수신·발신 언어 설정 |
| `/ct` · `/ct status` | 빠른 설정 및 상태 열기 |
| `/ct usage` | DeepL API 사용량 확인 |
| `/ct ignore <user\|channel\|guild> <ID>` | 무시 목록에 추가 (`unignore`로 해제) |

## 주의사항

- 번역할 텍스트는 선택한 외부 번역 서비스로 전송됩니다. 민감한 대화에서는 자동 번역을 끄세요.
- API 키는 Sunbird `plugins.json`에 평문으로 저장되므로 설정 파일이나 백업을 공유하지 마세요.

## 개발

```sh
npm ci
npm run typecheck
npm test
```

`npm test`는 `dist/chatTranslator.js`를 다시 빌드한 뒤 오프라인 모의 호스트 및 `quickjs-emscripten` 테스트를 실행합니다.

## 라이선스 및 출처

- **GPL-3.0-or-later** ([LICENSE](LICENSE)).
- Rain ChatTranslator 1.0.8 (MPL-2.0), Equicord/Vencord 언어 카탈로그 (GPL-3.0-or-later), Sunbird `phoenix.d.ts` (EUPL-1.2), `cyrb64` (public domain)를 참조했습니다. Discord, Sunbird 및 각 번역 서비스의 공식 플러그인이 아닙니다.
