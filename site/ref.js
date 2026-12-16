// Referral code: company.html?ref=CODE (from a client's "Refer & earn" link). Kept for 60 days in this browser
// and added to every WhatsApp message to GL, so we know who referred the business.
(function(){try{
 var q=new URLSearchParams(location.search).get('ref'),K='gl.ref',now=Date.now(),code='';
 if(q&&/^[A-Z0-9]{1,8}-[A-Z0-9]{4}$/i.test(q)){code=q.toUpperCase();localStorage.setItem(K,JSON.stringify({c:code,t:now}))}
 else{var s=JSON.parse(localStorage.getItem(K)||'null');if(s&&s.c&&now-s.t<60*864e5)code=s.c}
 if(!code)return;
 var tag=' (Referral code: '+code+')';
 var fix=function(){document.querySelectorAll('a[href*="wa.me/60103568678"]').forEach(function(a){var u=new URL(a.href),t=u.searchParams.get('text')||'Hi GL Future Trend';if(t.indexOf('Referral code')<0){a.href=u.origin+u.pathname+'?text='+encodeURIComponent(t+tag)}})};
 fix();document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="wa.me/60103568678"]');if(a)fix()},true);
 var b=document.createElement('div');b.className='refbar';b.textContent='🎁 You were referred by a GL client. Message us on WhatsApp and your code '+code+' is included automatically.';
 b.style.cssText='background:#fff4d6;color:#5a4300;padding:10px 16px;text-align:center;font-size:14px';document.body.insertBefore(b,document.body.firstChild);
}catch(e){}})();
