/** Deterministic production-build browser smoke. No provider or weather calls. Start Next on 127.0.0.1:3105. */
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const origin = "http://127.0.0.1:3105";
const target = process.env.REJSE_QA_DIR || join(tmpdir(), "rejsekompas-qa");
await mkdir(target, {recursive:true});
const browser = await chromium.launch({...(process.env.CHROMIUM_BIN ? {executablePath: process.env.CHROMIUM_BIN} : {}), headless:true});
const dates = {departDate:"2027-02-10",returnDepartDate:"2027-02-17",arriveDate:"2027-02-10",returnArriveDate:"2027-02-17"};
const fixtures = ["phuket","bangkok","krabi","koh_samui"].map((id,i)=>({
  id:"qa-"+id,isDemo:true,priceStatus:"demo",destinationId:id,destinationLabel:["Phuket","Bangkok","Krabi","Koh Samui"][i],
  nights:7,score:1-i/10,explanation:"Syntetisk lokal test, ikke et bookingtilbud.",matchReasons:["Testdata"],
  flight:{...dates, id:"flight-"+id,destinationId:id,airline:"Test Airways",direct:i%2===0,departAirportCode:"CPH",priceBasisDKKPerAdult:3000+i*100,bookingUrl:"https://example.com"},
  hotel:{id:"hotel-"+id,destinationId:id,name:"Testhotel "+(i+1),areaLabel:"Testområde",pool:i%2===0,beachDistanceKm:0.3+i/4,rating:9.4-i/3,reviewCount:30,checkInDate:dates.departDate,checkOutDate:dates.returnDepartDate,priceBasisDKKPerRoom:4000,bookingUrl:"https://example.com"},
  flightBasisDKKTotal:6000+200*i,hotelBasisDKKTotal:4000,totalBasisDKK:10000+200*i,scoreBreakdown:{},
  bagageDKKTotal:null,localTaxesDKKTotal:null,
}));
try {
  for (const width of [320,390,768,1440]) {
    const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1});
    let posts=0,mode="results",imageErrors=[],externalRequests=[];
    await context.route("**/*", async r=>{
      const req=r.request(),url=new URL(req.url());
      if(url.origin!==origin) {externalRequests.push(url.hostname); return r.abort();}
      if(url.pathname==="/api/search" && req.method()==="POST"){
        posts++;
        return r.fulfill({status:mode==="error"?503:200,contentType:"application/json",body:JSON.stringify({status:"ok",proposals:mode==="empty"?[]:fixtures})});
      }
      if(url.pathname.startsWith("/api/")) return r.fulfill({status:200,contentType:"application/json",body:"{}"});
      return r.continue();
    });
    const page=await context.newPage();
    page.on("response", r=>{if(r.status()>=400 && r.url().includes(".svg"))imageErrors.push(r.url())});
    await page.goto(origin+"/",{waitUntil:"networkidle"});
    const overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,`overflow width ${width}`);
    await overflow();
    await page.screenshot({path:`${target}/idle-${width}.png`,fullPage:true});
    const dest=page.locator("#destination");
    await dest.fill("Phuket");
    await page.getByRole("button",{name:"Søg rejser",exact:false}).click();
    await page.getByRole("heading",{name:"Rejseforslag"}).waitFor();
    assert.equal(await page.locator("article.travel-card").count(),4);
    assert.equal(await page.getByRole("link",{name:/hos udbyderen/}).count(),0);
    await overflow(); await page.screenshot({path:`${target}/results-${width}.png`,fullPage:true});
    const picks=page.locator(".travel-card-actions input[type=checkbox]");
    for(let i=0;i<3;i++)await picks.nth(i).click();
    assert.equal(await picks.nth(3).isDisabled(),true);
    await page.getByRole("heading",{name:"Sammenlign dine forslag"}).waitFor();
    assert.equal(await page.locator(".comparison-table thead th[scope=col]:not(:first-child)").count(),3);
    await page.getByRole("combobox",{name:"Sortér forslag"}).selectOption("price");
    assert.equal(posts,1);
    await overflow(); await page.screenshot({path:`${target}/compare-${width}.png`,fullPage:true});
    await dest.fill("Lissabon"); await page.getByText(/Søgevalg ændret/).waitFor();
    if(width===390) {
      mode="error"; await page.getByRole("button",{name:"Søg rejser",exact:false}).click(); await page.getByRole("alert").waitFor();
      await page.screenshot({path:`${target}/error-390.png`,fullPage:true});
      mode="empty"; await page.getByRole("button",{name:"Søg rejser",exact:false}).click(); await page.getByText(/Ingen forslag matcher/).waitFor();
      await page.screenshot({path:`${target}/empty-390.png`,fullPage:true}); await overflow();
    }
    assert.equal(imageErrors.length,0); assert.equal(externalRequests.length,0);
    await context.close(); console.log(JSON.stringify({width,posts,overflow:false,noExternalRequests:true,imageErrors:0}));
  }
} finally { await browser.close(); }
