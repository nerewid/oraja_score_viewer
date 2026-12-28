// このファイルは自動生成です。直接編集しないでください。
// 元ファイル: js/template.njk / 再生成: npm run build:template
(function() {(window.nunjucksPrecompiled = window.nunjucksPrecompiled || {})["template.njk"] = (function() {
function root(env, context, frame, runtime, cb) {
var lineno = 0;
var colno = 0;
var output = "";
try {
var parentTemplate = null;
output += "\n<div class=\"score-log-header\">\n    <h2>";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"history"), env.opts.autoescape);
output += "</h2>\n    <div class=\"score-log-tools\">\n        <span id=\"song-search-count\" class=\"song-search-count\" role=\"status\"></span>\n        <input type=\"search\" id=\"song-search\" class=\"song-search\" placeholder=\"";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"searchPlaceholder"), env.opts.autoescape);
output += "\" aria-label=\"";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"searchPlaceholder"), env.opts.autoescape);
output += "\" autocomplete=\"off\">\n        <button id=\"downloadJson\" class=\"btn\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"downloadJson"), env.opts.autoescape);
output += "</button>\n    </div>\n</div>\n\n<div id=\"paginated-content\">\n";
frame = frame.push();
var t_3 = runtime.contextOrFrameLookup(context, frame, "days");
if(t_3) {t_3 = runtime.fromIterator(t_3);
var t_2 = t_3.length;
for(var t_1=0; t_1 < t_3.length; t_1++) {
var t_4 = t_3[t_1];
frame.set("day", t_4);
frame.set("loop.index", t_1 + 1);
frame.set("loop.index0", t_1);
frame.set("loop.revindex", t_2 - t_1);
frame.set("loop.revindex0", t_2 - t_1 - 1);
frame.set("loop.first", t_1 === 0);
frame.set("loop.last", t_1 === t_2 - 1);
frame.set("loop.length", t_2);
output += "\n    <div class=\"date-section\" data-page-item>\n        <h2 class=\"date-title\">\n            <span>";
output += runtime.suppressValue(runtime.memberLookup((t_4),"date"), env.opts.autoescape);
output += "</span>\n            ";
if(runtime.memberLookup((t_4),"notes")) {
output += "<span class=\"date-title-notes\">";
output += runtime.suppressValue(runtime.memberLookup((t_4),"notes"), env.opts.autoescape);
output += "</span>";
;
}
output += "\n        </h2>\n        ";
frame = frame.push();
var t_7 = runtime.memberLookup((t_4),"groups");
if(t_7) {t_7 = runtime.fromIterator(t_7);
var t_6 = t_7.length;
for(var t_5=0; t_5 < t_7.length; t_5++) {
var t_8 = t_7[t_5];
frame.set("group", t_8);
frame.set("loop.index", t_5 + 1);
frame.set("loop.index0", t_5);
frame.set("loop.revindex", t_6 - t_5);
frame.set("loop.revindex0", t_6 - t_5 - 1);
frame.set("loop.first", t_5 === 0);
frame.set("loop.last", t_5 === t_6 - 1);
frame.set("loop.length", t_6);
output += "\n        <div class=\"update-group\">\n            <h3 class=\"update-group-title\"";
if(runtime.memberLookup((t_8),"color")) {
output += " style=\"border-color: ";
output += runtime.suppressValue(runtime.memberLookup((t_8),"color"), env.opts.autoescape);
output += ";\"";
;
}
output += ">";
output += runtime.suppressValue(runtime.memberLookup((t_8),"label"), env.opts.autoescape);
output += "</h3>\n            <ul class=\"title-list\">\n            ";
frame = frame.push();
var t_11 = runtime.memberLookup((t_8),"items");
if(t_11) {t_11 = runtime.fromIterator(t_11);
var t_10 = t_11.length;
for(var t_9=0; t_9 < t_11.length; t_9++) {
var t_12 = t_11[t_9];
frame.set("item", t_12);
frame.set("loop.index", t_9 + 1);
frame.set("loop.index0", t_9);
frame.set("loop.revindex", t_10 - t_9);
frame.set("loop.revindex0", t_10 - t_9 - 1);
frame.set("loop.first", t_9 === 0);
frame.set("loop.last", t_9 === t_10 - 1);
frame.set("loop.length", t_10);
output += "\n                <li class=\"title-item\" data-song-title=\"";
output += runtime.suppressValue(runtime.memberLookup((t_12),"title"), env.opts.autoescape);
output += "\"><button type=\"button\" class=\"song-title-link\" title=\"";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"showSongHistory"), env.opts.autoescape);
output += "\">";
output += runtime.suppressValue(runtime.memberLookup((t_12),"title"), env.opts.autoescape);
output += "</button>\n                    <span class=\"diff-label\">";
output += runtime.suppressValue(runtime.memberLookup((t_12),"label"), env.opts.autoescape);
output += "</span>\n                    <span class=\"diff-old\">";
output += runtime.suppressValue(runtime.memberLookup((t_12),"oldValue"), env.opts.autoescape);
output += " →</span>\n                    <span class=\"diff-new\">";
output += runtime.suppressValue(runtime.memberLookup((t_12),"newValue"), env.opts.autoescape);
output += "</span>\n                    ";
if(runtime.memberLookup((t_12),"rate")) {
output += "<span class=\"diff-rate\">";
output += runtime.suppressValue(runtime.memberLookup((t_12),"rate"), env.opts.autoescape);
output += "</span>";
;
}
output += "\n                </li>\n            ";
;
}
}
frame = frame.pop();
output += "\n            </ul>\n        </div>\n        ";
;
}
}
frame = frame.pop();
output += "\n    </div>\n";
;
}
}
frame = frame.pop();
output += "\n</div>\n<p id=\"song-search-empty\" class=\"song-search-empty\" hidden>";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"searchNoMatch"), env.opts.autoescape);
output += "</p>\n\n<!-- 曲ごとの更新履歴（曲名をクリックすると開く） -->\n<dialog id=\"song-history-dialog\" class=\"song-history-dialog\" aria-labelledby=\"song-history-title\">\n    <div class=\"song-history-head\">\n        <h3 id=\"song-history-title\"></h3>\n        <button type=\"button\" id=\"song-history-close\" class=\"btn\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"close"), env.opts.autoescape);
output += "</button>\n    </div>\n    <div class=\"song-history-body\">\n        <table class=\"data-table\">\n            <thead>\n                <tr>\n                    <th>";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"colDate"), env.opts.autoescape);
output += "</th>\n                    <th>";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"colLamp"), env.opts.autoescape);
output += "</th>\n                    <th class=\"numeric-cell\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"colBp"), env.opts.autoescape);
output += "</th>\n                    <th class=\"numeric-cell\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"colScore"), env.opts.autoescape);
output += "</th>\n                    <th class=\"numeric-cell\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"colRate"), env.opts.autoescape);
output += "</th>\n                </tr>\n            </thead>\n            <tbody id=\"song-history-rows\"></tbody>\n        </table>\n    </div>\n</dialog>\n\n<!-- ページネーション（下部のみ） -->\n<div class=\"pagination-container\" id=\"results-pagination\">\n    <div class=\"pagination-controls\">\n        <button id=\"results-first-page\">&lt;&lt;</button>\n        <button id=\"results-prev-page\">&lt;</button>\n        <span id=\"results-page-numbers\"></span>\n        <button id=\"results-next-page\">&gt;</button>\n        <button id=\"results-last-page\">&gt;&gt;</button>\n    </div>\n    <div class=\"pagination-info\">\n        <select id=\"results-items-per-page\">\n            <option value=\"10\">10";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n            <option value=\"20\">20";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n            <option value=\"50\">50";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n            <option value=\"100\" selected>100";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n        </select>\n        <span id=\"results-page-info\"></span>\n    </div>\n</div>\n";
if(parentTemplate) {
parentTemplate.rootRenderFunc(env, context, frame, runtime, cb);
} else {
cb(null, output);
}
;
} catch (e) {
  cb(runtime.handleError(e, lineno, colno));
}
}
return {
root: root
};

})();
})();
