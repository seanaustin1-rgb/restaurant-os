import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,it,expect,vi} from "vitest";
vi.mock("./actions",()=>({markWrittenRead:vi.fn(),takeQuiz:vi.fn()}));
import {SafeLessonText} from "./lesson-content";
describe("written lesson rendering",()=>{
 it("keeps single line breaks and shows lists as lists",()=>{
  vi.stubGlobal("React",React);
  const html=renderToStaticMarkup(React.createElement(SafeLessonText,{body:"Greet the table\nOffer water\n\n- Smile"}));
  expect(html).toContain('<p class="whitespace-pre-line">Greet the table\nOffer water</p>');expect(html).toContain("list-disc");
  vi.unstubAllGlobals();
 });
 it("renders Markdown while dropping HTML, scripts, remote images and active links",()=>{
  vi.stubGlobal("React",React);
  const html=renderToStaticMarkup(React.createElement(SafeLessonText,{body:'# Service\n\n<script>alert(1)</script>\n\n<img src="https://tracker.example/a">\n\n![Track](https://tracker.example/b)\n\n[Click](javascript:alert(1))\n\n**Read this**'} ));
  expect(html).toContain("<h1>Service</h1>");expect(html).toContain("<strong>Read this</strong>");
  expect(html).not.toMatch(/<script|<img|<iframe|href=|src=/i);
  vi.unstubAllGlobals();
 });
});

