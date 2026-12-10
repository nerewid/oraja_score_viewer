// このファイルは自動生成です。直接編集しないでください。
// 元ファイル: js/template.njk / 再生成: npm run build:template
(function() {(window.nunjucksPrecompiled = window.nunjucksPrecompiled || {})["template.njk"] = (function() {
function root(env, context, frame, runtime, cb) {
var lineno = 0;
var colno = 0;
var output = "";
try {
var parentTemplate = null;
output += "<!DOCTYPE html>\n<html>\n<head>\n    <meta charset=\"UTF-8\">\n    <title>Player Clear Information</title>\n    <link rel=\"stylesheet\" href=\"style.css\">\n</head>\n<body>\n    <div style=\"display: inline-flex; justify-content: space-between;\">\n        <span style=\"font-size: 1.5em; font-weight: bold;\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"history"), env.opts.autoescape);
output += "    </span>\n        <button id=\"downloadJson\" style=\"margin-left: 10px;\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"downloadJson"), env.opts.autoescape);
output += "</button>\n    </div>\n\n    <div id=\"paginated-content\">\n    ";
var t_1;
t_1 = {};
frame.set("notes_data_map", t_1, true);
if(frame.topLevel) {
context.setVariable("notes_data_map", t_1);
}
if(frame.topLevel) {
context.addExport("notes_data_map", t_1);
}
output += " ";
output += "\n    ";
frame = frame.push();
var t_4 = runtime.contextOrFrameLookup(context, frame, "clear_info");
if(t_4) {t_4 = runtime.fromIterator(t_4);
var t_3 = t_4.length;
for(var t_2=0; t_2 < t_4.length; t_2++) {
var t_5 = t_4[t_2];
frame.set("date_data", t_5);
frame.set("loop.index", t_2 + 1);
frame.set("loop.index0", t_2);
frame.set("loop.revindex", t_3 - t_2);
frame.set("loop.revindex0", t_3 - t_2 - 1);
frame.set("loop.first", t_2 === 0);
frame.set("loop.last", t_2 === t_3 - 1);
frame.set("loop.length", t_3);
output += "\n        <div class=\"date-section\" data-page-item>\n            <h2 class=\"date-title\">";
output += runtime.suppressValue(runtime.memberLookup((t_5),"date"), env.opts.autoescape);
output += " ";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "notes")),runtime.memberLookup((t_5),"date")), env.opts.autoescape);
output += "Notes</h2>\n            ";
var t_6;
t_6 = [];
frame.set("displayed_clear_lamps", t_6, true);
if(frame.topLevel) {
context.setVariable("displayed_clear_lamps", t_6);
}
if(frame.topLevel) {
context.addExport("displayed_clear_lamps", t_6);
}
output += "\n            ";
frame = frame.push();
var t_9 = runtime.memberLookup((t_5),"titles");
if(t_9) {t_9 = runtime.fromIterator(t_9);
var t_8 = t_9.length;
for(var t_7=0; t_7 < t_9.length; t_7++) {
var t_10 = t_9[t_7];
frame.set("title_data", t_10);
frame.set("loop.index", t_7 + 1);
frame.set("loop.index0", t_7);
frame.set("loop.revindex", t_8 - t_7);
frame.set("loop.revindex0", t_8 - t_7 - 1);
frame.set("loop.first", t_7 === 0);
frame.set("loop.last", t_7 === t_8 - 1);
frame.set("loop.length", t_8);
output += "\n                ";
var t_11;
t_11 = runtime.memberLookup((t_10),"data");
frame.set("data", t_11, true);
if(frame.topLevel) {
context.setVariable("data", t_11);
}
if(frame.topLevel) {
context.addExport("data", t_11);
}
output += "\n                ";
var t_12;
t_12 = runtime.memberLookup((t_10),"title");
frame.set("title", t_12, true);
if(frame.topLevel) {
context.setVariable("title", t_12);
}
if(frame.topLevel) {
context.addExport("title", t_12);
}
output += "\n                ";
if(!runtime.inOperator(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear"),runtime.contextOrFrameLookup(context, frame, "displayed_clear_lamps"))) {
output += "\n                    ";
if(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear") == "-1") {
output += "\n                        <h3 style=\"background-color: rgba(240, 240, 240, 0.15); padding: 5px 10px; border-radius: 4px;\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"bpOnly"), env.opts.autoescape);
output += "</h3>\n                        <ul class=\"title-list\">\n                        ";
var t_13;
t_13 = runtime.contextOrFrameLookup(context, frame, "displayed_clear_lamps") + [runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear")];
frame.set("displayed_clear_lamps", t_13, true);
if(frame.topLevel) {
context.setVariable("displayed_clear_lamps", t_13);
}
if(frame.topLevel) {
context.addExport("displayed_clear_lamps", t_13);
}
output += "\n                    ";
;
}
else {
output += "\n                        <h3 style=\"color: ";
output += runtime.suppressValue(runtime.memberLookup((runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "clear_status")),runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear"))),"color"), env.opts.autoescape);
output += "; background-color: rgba(240, 240, 240, 0.15); padding: 5px 10px; border-radius: 4px;\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"newClear"), env.opts.autoescape);
output += runtime.suppressValue(runtime.memberLookup((runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "clear_status")),runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear"))),"name"), env.opts.autoescape);
output += "</h3>\n                        <ul class=\"title-list\">\n                        ";
var t_14;
t_14 = runtime.contextOrFrameLookup(context, frame, "displayed_clear_lamps") + [runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"clear")];
frame.set("displayed_clear_lamps", t_14, true);
if(frame.topLevel) {
context.setVariable("displayed_clear_lamps", t_14);
}
if(frame.topLevel) {
context.addExport("displayed_clear_lamps", t_14);
}
output += "\n                    ";
;
}
output += "\n                ";
;
}
output += "\n                <li class=\"title-item\">";
output += runtime.suppressValue(runtime.contextOrFrameLookup(context, frame, "title"), env.opts.autoescape);
output += "\n                    <ul class=\"bp-list\">\n                    <li>BP: ";
if(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"old_bp") != 2147483647) {
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"old_bp"), env.opts.autoescape);
;
}
else {
output += "Not Played";
;
}
output += " -> ";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "data")),"new_bp"), env.opts.autoescape);
output += "</li>\n                    </ul>\n                </li>\n            ";
;
}
}
frame = frame.pop();
output += "\n            ";
if(runtime.memberLookup((t_5),"score_updates") && env.getFilter("length").call(context, runtime.memberLookup((t_5),"score_updates")) > 0) {
output += "\n                <h3 style=\"background-color: rgba(240, 240, 240, 0.15); padding: 5px 10px; border-radius: 4px;\">";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"scoreUpdate"), env.opts.autoescape);
output += "</h3>\n                <ul class=\"title-list\">\n                ";
frame = frame.push();
var t_17 = runtime.memberLookup((t_5),"score_updates");
if(t_17) {t_17 = runtime.fromIterator(t_17);
var t_16 = t_17.length;
for(var t_15=0; t_15 < t_17.length; t_15++) {
var t_18 = t_17[t_15];
frame.set("score_data", t_18);
frame.set("loop.index", t_15 + 1);
frame.set("loop.index0", t_15);
frame.set("loop.revindex", t_16 - t_15);
frame.set("loop.revindex0", t_16 - t_15 - 1);
frame.set("loop.first", t_15 === 0);
frame.set("loop.last", t_15 === t_16 - 1);
frame.set("loop.length", t_16);
output += "\n                    <li class=\"title-item\">";
output += runtime.suppressValue(runtime.memberLookup((t_18),"title"), env.opts.autoescape);
output += "\n                        <ul class=\"bp-list\">\n                            <li>Score: ";
output += runtime.suppressValue(runtime.memberLookup((t_18),"old_score"), env.opts.autoescape);
output += " → ";
output += runtime.suppressValue(runtime.memberLookup((t_18),"new_score"), env.opts.autoescape);
if(runtime.memberLookup((t_18),"score_rate")) {
output += " (";
output += runtime.suppressValue(runtime.memberLookup((t_18),"score_rate"), env.opts.autoescape);
output += "%)";
;
}
output += "</li>\n                        </ul>\n                    </li>\n                ";
;
}
}
frame = frame.pop();
output += "\n                </ul>\n            ";
;
}
output += "\n        </div>\n    ";
;
}
}
frame = frame.pop();
output += "\n    </div>\n\n    <!-- ページネーション（下部のみ） -->\n    <div class=\"pagination-container\" id=\"results-pagination\">\n        <div class=\"pagination-controls\">\n            <button id=\"results-first-page\">&lt;&lt;</button>\n            <button id=\"results-prev-page\">&lt;</button>\n            <span id=\"results-page-numbers\"></span>\n            <button id=\"results-next-page\">&gt;</button>\n            <button id=\"results-last-page\">&gt;&gt;</button>\n        </div>\n        <div class=\"pagination-info\">\n            <select id=\"results-items-per-page\">\n                <option value=\"10\">10";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n                <option value=\"20\">20";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n                <option value=\"50\">50";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n                <option value=\"100\" selected>100";
output += runtime.suppressValue(runtime.memberLookup((runtime.contextOrFrameLookup(context, frame, "i18n")),"daysPerPage"), env.opts.autoescape);
output += "</option>\n            </select>\n            <span id=\"results-page-info\"></span>\n        </div>\n    </div>\n</body>\n</html>";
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
