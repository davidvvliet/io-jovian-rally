// Power-up 5: a black hole over the road. What light does near one, in closed form:
//   the middle is black, a thin ring of light lies close around it, and of the disc of hot gas one sees the far half lifted over the top, because its light is bent round the hole.
//   HOLE is a piece of GLSL that both use: the lens that is drawn after post.js, and the plain picture for Performance mode.
export const R = 0.15 // radius of the black middle, as a share of the half size of the picture
export const HOLE = `
// Gas in the disc, at l (in radii of the hole) and angle a: white-gold inside, rust outside, torn into streaks by its own speed. co: 1 where it comes toward us
vec4 gas(float l,float a,float co,float on,float fine){
  float lg=log(l),turn=time*.42,s1=texture2D(boil,vec2(a+lg*1.25+turn,lg*.75-time*.05)).r,s2=texture2D(boil,vec2(a*2.+lg*2.1+turn*1.7,lg*1.6)).g,s3=texture2D(boil,vec2(a*3.+lg*2.6+turn*2.3,lg*3.1)).r;
  s2=mix(.36,s2,.35+.65*fine);s3=mix(.5,s3,fine);                      // from afar only the broad streaks: thin ones would flicker
  float band=smoothstep(1.62,2.05,l)*(1.-smoothstep(3.3,5.9,l)),den=clamp(.30+1.0*s1*s1+.75*s2*s2+.30*s3-.12*l,0.,1.)*band;
  float hot=clamp(1.05-(l-1.7)*.36+(s2-.5)*.8+(s1-.5)*.5,0.,1.),beam=pow(1.+.50*co,2.);                            // light of gas that comes toward us is brighter: one side shines
  vec3 c=mix(mix(vec3(.42,.060,.008),vec3(1.35,.42,.045),smoothstep(.0,.45,hot)),vec3(1.75,1.50,1.10),smoothstep(.42,1.,hot));
  return vec4(c*(.10+1.25*den*den+.5*den)*beam,1.)*min(1.,den*1.8)*on;
}
// p: place in the picture, -1 to 1. tilt: how steeply we look down on the disc
vec4 hole(vec2 p,float tilt,float on,float soft){
  float r0=${R.toFixed(3)}*on,k=1./max(r0,.001),b=1.62,t=clamp(tilt,.12,.9);p=mat2(.985,.174,-.174,.985)*p;vec2 q=p*k;float r=length(q),px=soft*k,fine=1.-smoothstep(.025,.11,px);
  vec4 o=vec4(0.);
  if(q.y>0.){                                                        // the far half: x2/l2 + y2/(l2 t2 + b2) = 1, solved for l
    float tt=t*t,w=b*b-q.y*q.y-q.x*q.x*tt,L=(-w+sqrt(w*w+4.*tt*q.x*q.x*b*b))/(2.*tt),l=sqrt(max(L,0.));
    if(l>1.4)o=gas(l,atan(q.y/sqrt(l*l*tt+b*b)*l,q.x)*.31831,-q.x/l,on,fine);
  }
  float dark=1.-smoothstep(1.02-px,1.02+px,r);o*=1.-dark;o.a=max(o.a,dark);
  float ring=exp(-sq((r-1.13)/(.050+px*.6)));o.rgb+=vec3(1.7,1.38,.92)*ring*(1.15-.55*q.x/max(r,.1))*on;o.a=max(o.a,ring*.8*on);
  float under=exp(-sq((r-1.33)/(.10+px)))*smoothstep(.1,-.5,q.y);o.rgb+=vec3(1.25,.55,.14)*under*.55*on;          // the underside of the far half, once more round the hole
  if(q.y<=0.){float l=length(vec2(q.x,q.y/t));if(l>1.4){vec4 g=gas(l,atan(q.y/t,q.x)*.31831,-q.x/l,on,fine);o=o*(1.-g.a)+g;}}
  o.rgb+=vec3(1.1,.48,.12)*exp(-max(0.,r-1.)*1.15)*.26*(1.-dark)*on;                                      // glow of it all in the dust
  o.rgb=1.-exp(-o.rgb*1.25);return o;
}
`
