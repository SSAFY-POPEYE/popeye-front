import { mockedApis } from './mockedApis.js';

// API ID별 핸들러. 1단계에서 docs/03-api.md와 mocks/fixtures를 보고 채운다.
// 예: { 'API-03': [http.get(...)] }
const handlersByApi = {};

// mockedApis에 있는 API의 핸들러만 등록한다.
export const handlers = mockedApis.flatMap((apiId) => handlersByApi[apiId] ?? []);
