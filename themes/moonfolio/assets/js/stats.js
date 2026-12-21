/* 轻量访问统计：每次页面加载上报一次路径，不含任何个人信息。 */
(function () {
    'use strict';
    try {
        var path = window.location.pathname || '/';
        if (path.length > 120 || /^\/admin(\/|$)/.test(path)) return;
        var body = JSON.stringify({ path: path });
        if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/stats', new Blob([body], { type: 'application/json' }));
        } else {
            fetch('/api/stats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body,
                keepalive: true,
            }).catch(function () {});
        }
    } catch (error) { /* 统计失败不影响页面 */ }
})();
