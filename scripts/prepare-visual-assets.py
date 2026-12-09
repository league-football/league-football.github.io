import io, pathlib, urllib.request
from PIL import Image, ImageOps
root=pathlib.Path("assets/visual");root.mkdir(parents=True,exist_ok=True)
sources={
"stadium":"https://images.pexels.com/photos/28827841/pexels-photo-28827841/free-photo-of-illuminated-soccer-stadium-at-night.jpeg?auto=compress&dpr=1&h=750&w=1260",
"ball":"https://upload.wikimedia.org/wikipedia/commons/7/7f/Adidas_soccer_ball_on_a_grass_pitch_%28Unsplash%29.jpg"
}
for key,url in sources.items():
 req=urllib.request.Request(url,headers={"User-Agent":"LeagueFootball website visual preview/1.0"})
 with urllib.request.urlopen(req,timeout=30) as resp:
  raw=resp.read(8_000_000)
 img=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
 for name,size in [("wide",(960,420)),("phone",(480,240))]:
  target=root/f"{key}-{name}.webp"
  ImageOps.fit(img,size,method=Image.Resampling.LANCZOS,centering=(.5,.55)).save(target,quality=75,method=6)
  assert target.stat().st_size<160000,(target,target.stat().st_size)
  print(target,target.stat().st_size)
