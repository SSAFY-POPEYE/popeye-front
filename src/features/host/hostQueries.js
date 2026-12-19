import { toValue } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { API, getHostPopup, getHostPopups } from '@/shared/api/endpoints.js';
import { dataWithCode } from '@/shared/api/queryData.js';
import { PAGE_SIZE } from '@/shared/config.js';

// 팝업 관리의 조회 훅 (docs/02-screens.md FN-12). queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 화면 조회(API-16, 17)라 자동으로 다시 조회하지 않는다 (queryClient 기본값).

/** 관리하는 팝업 목록의 캐시 키 앞부분. 등록에 성공하면 이 키로 지운다 */
export const HOST_POPUPS_KEY = 'host-popups';

/**
 * API-16 관리하는 팝업 목록. 다음 페이지를 받는 동안 보던 페이지를 그대로 보여준다.
 * @param {import('vue').MaybeRefOrGetter<number>} page 1부터 (주소의 ?page=)
 */
export const useHostPopups = (page) => useQuery({
  queryKey: [HOST_POPUPS_KEY, page],
  queryFn: ({ signal }) => getHostPopups(
    { page: toValue(page) - 1, size: PAGE_SIZE },
    { signal },
  ).then(dataWithCode(API.HOST_POPUP_LIST, 'HOST_POPUP_LIST')),
  placeholderData: keepPreviousData,
});

/**
 * API-17 관리하는 팝업 상세.
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const useHostPopup = (popupId) => useQuery({
  queryKey: ['host-popup', popupId],
  queryFn: ({ signal }) => getHostPopup(toValue(popupId), { signal })
    .then(dataWithCode(API.HOST_POPUP_DETAIL, 'HOST_POPUP_DETAIL')),
});
