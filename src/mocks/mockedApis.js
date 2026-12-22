// 여기 있는 API만 MSW가 답한다. 실제 서버에 붙인 API는 지운다 (docs/08-local-backend.md 4절).
// 실제 서버에 붙임 (응답이 mocks/fixtures와 같음을 확인): 12-15 API-01~05, 13, 14. 12-16 API-15~17.
// 12-16 오후 API-06~10(queue-app 8081), 18. 12-17 API-11·12(core가 QUEUE_BASE_URL로 queue-app에 확인).
// 12-22 관리자 리포트 ADMIN-01~04(백엔드 API-19~22, features/admin/adminReportApi.js).
// 이 API들은 백엔드를 띄워야 개발 서버에서 답한다. 실패 시나리오(?mock=)는 그대로 MSW가 답한다.
// 모두 붙여서 비어 있다. 새 API를 가짜로 먼저 만들 때 여기에 ID를 적는다.
export const mockedApis = [];
