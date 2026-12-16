// 여기 있는 API만 MSW가 답한다. 실제 서버에 붙인 API는 지운다 (docs/08-local-backend.md 4절).
// 실제 서버에 붙임 (응답이 mocks/fixtures와 같음을 확인): 12-15 API-01~05, 13, 14. 12-16 API-15~17.
// 12-16 오후 API-06~10(queue-app 8081), 18.
// 이 API들은 백엔드를 띄워야 개발 서버에서 답한다. 실패 시나리오(?mock=)는 그대로 MSW가 답한다.
// API-11·12는 백엔드가 아직 501이다 (08 5절).
// ADMIN-01~04는 관리자 리포트의 임시 계약이다 (features/admin/adminReportApi.js, 06 C-2).
export const mockedApis = [
  'API-11',
  'API-12',
  'ADMIN-01',
  'ADMIN-02',
  'ADMIN-03',
  'ADMIN-04',
];
