import { leafletCss, leafletJs } from './leaflet.generated';
import { color } from './theme';

/** OpenStreetMap needs to know which app is asking for map tiles, so the page has a real address. */
export const MAP_ORIGIN = 'https://ajayhamilton13-wq.github.io/';

export const mapHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:">
<style>${leafletCss}
html,body,#map{height:100%;margin:0;background:${color.mist}}
.leaflet-tile-pane{filter:saturate(.55) contrast(.95) brightness(1.04)}
.leaflet-control-attribution{font:11px sans-serif;color:${color.ink}}
.leaflet-control-attribution a{color:${color.ink}}
.pill{position:absolute;z-index:999;left:50%;transform:translateX(-50%);border:0;font:600 15px sans-serif;color:${color.ink};background:#fff;box-shadow:0 1px 5px rgba(18,49,46,.35)}
#back{bottom:28px;min-height:44px;padding:0 18px;border-radius:22px}
#back:active{transform:translateX(-50%) scale(.97)}
#note{bottom:84px;width:max-content;max-width:80%;padding:8px 14px;border-radius:8px;font-weight:500;font-size:14px;text-align:center;text-wrap:balance}
[hidden]{display:none!important}
</style></head><body><div id="map" role="img" aria-label="Map of your walk"></div>
<div id="note" class="pill" role="status" hidden>The map needs data to load. Your route is still here.</div>
<button id="back" class="pill" hidden>Back to route</button>
<script>${leafletJs}</script><script>
(function(){
  var note=document.getElementById('note'),back=document.getElementById('back');
  var map=L.map('map',{zoomControl:false}).setView([18.11,-77.3],9);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'\\u00a9 <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
    .on('tileerror',function(){note.hidden=false}).on('tileload',function(){note.hidden=true}).addTo(map);
  var under=L.polyline([],{color:'#fff',weight:10,opacity:.95}).addTo(map);
  var line=L.polyline([],{color:'${color.route}',weight:5}).addTo(map);
  var start=L.circleMarker([0,0],{radius:7,color:'${color.ink}',weight:4,fillColor:'#fff',fillOpacity:1});
  var end=L.circleMarker([0,0],{radius:9,color:'#fff',weight:3,fillColor:'${color.route}',fillOpacity:1});
  var live=false,moved=false,first=true;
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
  };
})();
</script></body></html>`;
