import { csv } from './core.mjs';

export function sheetSource(link, tab, clientId) {
  const url = new URL(link);
  const match = url.pathname.match(/^\/spreadsheets\/d\/(e\/)?([\w-]{16,})(?:\/|$)/);
  if (url.origin !== 'https://docs.google.com' || !match) {
    throw Error('Google 스프레드시트 주소를 확인해 주세요.');
  }

  const [, published, id] = match;
  if (published && url.pathname.endsWith('/pub') && url.searchParams.get('output') === 'csv') {
    const gid = url.searchParams.get('gid') || '0';
    if (!/^\d+$/.test(gid)) throw Error('잘못된 시트 번호입니다.');
    return { url: 'https://docs.google.com/spreadsheets/d/e/' + id + '/pub?gid=' + gid + '&single=true&output=csv' };
  }

  if (published) throw Error('게시된 시트를 쓰려면 CSV 주소를 입력해 주세요.');
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw Error('비공개 시트는 웹 애플리케이션용 OAuth 클라이언트 ID가 필요합니다. 아래에서 셀을 붙여넣을 수도 있어요.');
  }
  const range = tab ? "'" + tab.replaceAll("'", "''") + "'!A1:B202" : 'A1:B202';
  return {
    clientId,
    url: 'https://sheets.googleapis.com/v4/spreadsheets/' + id + '/values/' +
      encodeURIComponent(range) + '?valueRenderOption=UNFORMATTED_VALUE'
  };
}

let googleScript;

export function prepareGoogle() {
  if (googleScript) return googleScript;
  googleScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = resolve;
    script.onerror = () => {
      googleScript = null;
      reject(Error('Google 로그인 모듈을 불러올 수 없습니다.'));
    };
    document.head.append(script);
  });
  return googleScript;
}

export function authorize(clientId) {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
      include_granted_scopes: false,
      callback: result => {
        if (result.error || !result.access_token) reject(Error('읽기 권한이 승인되지 않았습니다.'));
        else resolve(result.access_token);
      },
      error_callback: () => reject(Error('Google 로그인 창이 닫혔거나 차단됐습니다.'))
    });
    client.requestAccessToken();
  });
}

export async function readSheet(source, token) {
  if (source.clientId && !token) throw Error('로그인을 다시 진행해 주세요.');
  const response = await fetch(source.url, {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(15000)
  });
  if (response.status === 401) throw Error('Google 인증이 만료되었습니다. 다시 연결해 주세요.');
  if (!response.ok) throw Error('시트의 접근 권한, 탭 이름과 Sheets API 설정을 확인하세요.');
  if (source.clientId) return (await response.json()).values || [];
  const text = await response.text();
  if (text.length > 2000000 || /^\s*</.test(text)) throw Error('게시된 CSV 형식을 확인해 주세요.');
  return csv(text);
}
