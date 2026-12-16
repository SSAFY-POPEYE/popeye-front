// 여기 있는 API만 MSW가 답한다. 실제 서버에 붙인 API는 지운다 (docs/08-local-backend.md 4절).
// 12-15 실제 서버에 붙임: API-01~05, 13, 14 (응답이 mocks/fixtures와 같음을 확인).
// 이 API들은 백엔드를 띄워야 개발 서버에서 답한다. 실패 시나리오(?mock=)는 그대로 MSW가 답한다.
export const mockedApis = [
  'API-06',
  'API-07',
  'API-08',
  'API-09',
  'API-10',
  'API-11',
  'API-12',
  'API-15',
  'API-16',
  'API-17',
  'API-18',
];
