// 画面の中の道（/reviews/1、/users/taro など）を直接開いたとき、index.html を返す（infra/cloudfront.tf。#100。中級を写した）。
// ファイルの道（/assets/index-xxxx.js など、最後に「.」を含むもの）と、/api/ は、そのまま通す。
// @ID は半角英数字と _ だけ（「.」を含まない）なので、/users/:username はいつも index.html になる。
// CloudFront Functions（cloudfront-js-2.0）で動く
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri.startsWith('/api/')) {
    return request;
  }
  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
