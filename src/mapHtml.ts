import { leafletCss, leafletJs } from './leaflet.generated';
import { color } from './theme';

/** OpenStreetMap needs to know which app is asking for map tiles, so the page has a real address. */
export const MAP_ORIGIN = 'https://ajayhamilton13-wq.github.io/';

export const mapHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:">
<style>${leafletCss}
html,body,#map{height:100%;margin:0;background:${color.dusk}}
/* Turns OpenStreetMap's daytime map into a night one: navy ground, light blue streets, pale names. */
.leaflet-tile-pane{filter:url(#night)}
.leaflet-container .leaflet-control-attribution{font:11px sans-serif;color:${color.text};background:${color.night}}
.leaflet-container .leaflet-control-attribution a{color:${color.text}}
.pill{position:absolute;z-index:999;left:50%;transform:translateX(-50%);border:0;font:600 15px sans-serif;color:${color.night};background:${color.text};box-shadow:0 1px 6px rgba(0,0,0,.4)}
#back{bottom:28px;min-height:44px;padding:0 18px;border-radius:22px}
#back:active{transform:translateX(-50%) scale(.97)}
#note{bottom:84px;width:max-content;max-width:80%;padding:8px 14px;border-radius:8px;font-weight:500;font-size:14px;text-align:center;text-wrap:balance}
[hidden]{display:none!important}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="night" color-interpolation-filters="sRGB"><feColorMatrix values=".299 .587 .114 0 0 .299 .587 .114 0 0 .299 .587 .114 0 0 0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues=".945 .917 .889 .860 .832 .804 .776 .747 .719 .691 .663 .576 .489 .402 .315 .227 .178 .129 .104 .078 .271"/><feFuncG type="table" tableValues=".961 .938 .916 .894 .871 .849 .827 .804 .782 .760 .737 .658 .579 .500 .420 .341 .290 .239 .206 .173 .416"/><feFuncB type="table" tableValues=".988 .976 .964 .952 .940 .927 .915 .903 .891 .879 .867 .798 .729 .660 .591 .522 .467 .412 .363 .314 .659"/></feComponentTransfer></filter></svg>
<div id="map" role="img" aria-label="Map of your walk"></div>
<div id="note" class="pill" role="status" hidden>The map needs data to load. Your route is still here.</div>
<button id="back" class="pill" hidden>Back to route</button>
<script>${leafletJs}</script><script>
(function(){
  var note=document.getElementById('note'),back=document.getElementById('back');
  var map=L.map('map',{zoomControl:false}).setView([18.11,-77.3],9);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'\\u00a9 <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> \\u00a9 <a href="https://openmaptiles.org/">OpenMapTiles</a>'})
    .on('tileerror',function(){note.hidden=false}).on('tileload',function(){note.hidden=true}).addTo(map);
  var under=L.polyline([],{color:'${color.lamp}',weight:18,opacity:.28,smoothFactor:0}).addTo(map);
  var line=L.polyline([],{color:'${color.lamp}',weight:6,smoothFactor:0}).addTo(map);
  var start=L.circleMarker([0,0],{radius:7,color:'${color.lamp}',weight:4,fillColor:'${color.dusk}',fillOpacity:1});
  var end=L.circleMarker([0,0],{radius:10,color:'${color.lamp}',weight:5,fillColor:'#fff',fillOpacity:1});
  var live=false,moved=false,first=true;
  // Wide enough to cover a street at every zoom.
  function widen(){
    var z=map.getZoom(),w=z>=19?22:z>=18?17:z>=17?13:z>=16?9:6;
    line.setStyle({weight:w});under.setStyle({weight:w+10});
  }
  map.on('zoomend',widen);
  function frame(){
    if(!line.getLatLngs().length)return;
    if(live)map.setView(end.getLatLng(),first?17:map.getZoom(),{animate:!first});
    else map.fitBounds(line.getBounds(),{padding:[36,36],maxZoom:17,animate:!first});
    first=false;
  }
  map.on('dragstart',function(){moved=true;back.hidden=false});
  back.onclick=function(){moved=false;back.hidden=true;frame()};
  window.setRoute=function(segs,isLive){
    live=isLive;
    if(!segs.length)return;
    under.setLatLngs(segs);line.setLatLngs(segs);
    var last=segs[segs.length-1];
    start.setLatLng(segs[0][0]).addTo(map);
    end.setLatLng(last[last.length-1]).addTo(map);
    if(!moved)frame();
    widen();
  };
})();
</script></body></html>`;
