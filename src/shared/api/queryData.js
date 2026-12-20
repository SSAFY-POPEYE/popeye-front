import { toValue } from 'vue';
import { API, getPopup } from './endpoints.js';
import { ApiError } from './http.js';

// 여러 기능이 함께 쓰는 조회 도우미. 화면은 응답의 code를 확인한 뒤 data만 쓴다.

/**
 * 성공 응답의 code가 예상과 다르면 data의 모양을 믿지 않고 실패로 다룬다 (docs/04-resilience.md 12절).
 * @param {{ id: string, type: string }} api endpoints.js의 API 항목
 * @param {string} expectedCode
 * @returns {(response: import('./endpoints.js').ApiResponse) => *} data를 돌려준다
 */
export const dataWithCode = (api, expectedCode) => (response) => {
  if (response.code === expectedCode) return response.data;
  if (import.meta.env.DEV) {
    console.warn('[query] 예상과 다른 성공 응답', { apiId: api.id, code: response.code });
  }
  throw new ApiError({
    kind: 'http',
    status: response.status,
    code: response.code,
    apiId: api.id,
    requestType: api.type,
  });
};

/**
 * API-04 팝업 상세의 조회 옵션. 팝업 상세, 머리말, 예약 화면이 같은 캐시(['popup', popupId])를 쓴다.
 * 값은 API-04의 data(PopupDetail)다.
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const popupDetailQuery = (popupId) => ({
  queryKey: ['popup', popupId],
  queryFn: ({ signal }) => getPopup(toValue(popupId), { signal })
    .then(dataWithCode(API.POPUP_DETAIL, 'POPUP_DETAIL')),
});
