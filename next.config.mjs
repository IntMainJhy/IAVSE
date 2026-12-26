import {fileURLToPath} from 'node:url';

// Preserve authored CSS order when shared rules are extracted across route bundles.
const config={
 // A short, shareable site address. Serve the same isolated HTML as the
 // downloadable file, without mounting a Next page or another preview frame.
 async rewrites(){
  return [{source:'/examples/:site([a-z0-9-]+)',destination:'/examples/:site/index.html'}];
 },
 webpack(config, {dev}) {
  if (!dev) {
   config.module.rules.push({
    test: /[\\/]route-styles[\\/]catalog\.css$/,
    enforce: 'pre',
    use: fileURLToPath(new URL('./scripts/catalog-styles.cjs', import.meta.url)),
   });
  }
  return config;
 },
 poweredByHeader:false,productionBrowserSourceMaps:false,outputFileTracingIncludes:{'/*':['./src/lib/template-library.json','./public/design-artifacts/**/*']},serverExternalPackages:['sanitize-html','sharp','nodemailer','pdfjs-dist'],experimental:{cpus:2,cssChunking:'strict'},async redirects(){return [{source:'/skills/:legacy(spaceyew|ergathia)-post.tar.gz',destination:'/skills/iavse-post.tar.gz',permanent:true},...['icon.png','symbol.svg'].map(file=>({source:'/brand/spaceyew-'+file,destination:'/brand/iavse-'+file,permanent:true}))]},async headers(){return[{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'X-Frame-Options',value:'DENY'},{key:'Cross-Origin-Opener-Policy',value:'same-origin'},{key:'Cross-Origin-Resource-Policy',value:'same-origin'},...(process.env.PUBLIC_URL?.startsWith('https://')?[{key:'Strict-Transport-Security',value:'max-age=31536000'}]:[]),{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}]},{source:'/blog/:handle',has:[{type:'query',key:'embed',value:'gallery'}],headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]},{source:'/blog/:handle/preview',headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]},{source:'/blogs/showcase/:handle',has:[{type:'query',key:'embed',value:'gallery'}],headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]},{source:'/resources/designs/:slug/preview',headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]},...['fonts','brand','template-covers','images/showcase','models','media/home','media/designs','media/product'].map(directory=>({source:'/'+directory+'/:path*',headers:[{key:'Cache-Control',value:'public, max-age=86400, stale-while-revalidate=604800'}]})),{source:'/fonts/:path*',headers:[{key:'Access-Control-Allow-Origin',value:'*'},{key:'Cross-Origin-Resource-Policy',value:'cross-origin'}]},{source:'/design-artifacts/:path*',headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'Cross-Origin-Resource-Policy',value:'cross-origin'},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]},{source:'/site-files/:path*',headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'Cross-Origin-Resource-Policy',value:'cross-origin'},{key:'Referrer-Policy',value:'no-referrer'}]}]}};
export default config;
