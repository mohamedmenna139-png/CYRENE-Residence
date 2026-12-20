'use client';
import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {api} from '@/lib/api/client';
import {PageHeader} from '@/components/ui/kit';
import {useLocale} from '@/lib/i18n/LocaleProvider';
import {formatDateTime} from '@/lib/format';
type Event={id:string;action:string;actorRole:string;note:string;createdAt:string};
type Case={id:string;kind:string;status:string;details:string;owner:{fullName:string};unit?:{number:string;block?:string;building?:string};content?:{title:string};startsAt?:string;endsAt?:string;createdAt:string;events:Event[]};
type Listing={id:string;kind:string;title:string;description:string;published:boolean;startsAt?:string;endsAt?:string};
const kinds:Record<string,[string,string]>={
 EVENT:['الفعاليات','Events'],HOTEL:['الفنادق','Hotels'],KIDS:['نادي الأطفال','Kids club'],MARKET:['السوق','Market'],NEIGHBOR_SERVICE:['خدمات الجيران','Neighbor services'],REWARD:['المكافآت','Rewards'],DIRECTORY:['الدليل','Directory'],SEA:['حالة البحر','Sea updates'],DISCOVER:['اكتشف سايرين','Discover'],
 AWAY_WATCH:['مراقبة الغياب','Away watch'],WATCH_REVIEW:['مراجعة أمنية','Security review'],DELIVERY:['تعليمات التسليم','Delivery instructions'],HOME_SAFETY:['أمان المنزل','Home safety'],RENTAL:['التأجير','Rental'],VALUATION:['التقييم','Valuation'],UTILITIES:['المرافق','Utilities'],VIOLATION:['المخالفات','Violation inquiry'],MEDICAL_ASSISTANCE:['مساعدة غير طارئة','Non-urgent assistance'],SMART_HOME_SUPPORT:['دعم المنزل الذكي','Smart home support'],DIGITAL_KEY_SUPPORT:['دعم المفتاح الرقمي','Digital key support']
};
kinds.TRANSPORTATION=["المواصلات","Transport schedules"];
const contentKinds=[...Object.keys(kinds).slice(0,9),"TRANSPORTATION"];
const states:Record<string,[string,string]>={OPEN:['قيد المراجعة','Open'],APPROVED:['معتمد','Approved'],REJECTED:['مرفوض','Rejected'],COMPLETED:['مكتمل','Completed'],CANCELLED:['ملغى','Cancelled'],CHECK:['جولة أمنية','Security check']};
export function ResidentLiveDesk({transportOnly=false}:{transportOnly?:boolean}={}){
 const {locale}=useLocale();const ar=locale==='ar';const t=(a:string,b:string)=>ar?a:b;const name=(s:string)=>kinds[s]?.[ar?0:1]??s;const status=(s:string)=>states[s]?.[ar?0:1]??s;
 const qc=useQueryClient();
 const cases=useQuery({queryKey:['resident-live','cases'],queryFn:()=>api.get<Case[]>('/resident-live/admin/cases'),refetchInterval:15000});
 const content=useQuery({queryKey:['resident-live','content'],queryFn:()=>api.get<Listing[]>('/resident-live/admin/content'),refetchInterval:15000});
 const staff=useQuery({queryKey:['resident-live','staff'],queryFn:()=>api.get<{userId:string;fullName:string}[]>('/resident-live/admin/security-staff'),enabled:!transportOnly});
 const [assignees,setAssignees]=useState<Record<string,string>>({});
 const [tab,setTab]=useState<'cases'|'content'>(transportOnly?'content':'cases');const [kind,setKind]=useState(transportOnly?'TRANSPORTATION':'EVENT');const [title,setTitle]=useState('');const [description,setDescription]=useState('');const [published,setPublished]=useState(true);
 const [notes,setNotes]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [filter,setFilter]=useState('ALL');
 async function run(fn:()=>Promise<unknown>){if(busy)return;setBusy(true);setError('');setSuccess('');try{await fn();setSuccess(t('تم الحفظ','Saved'));await qc.invalidateQueries({queryKey:['resident-live']});}catch(e){setError(e instanceof Error?e.message:t('تعذر الحفظ','Save failed'));}finally{setBusy(false);}}
 return <><PageHeader title={transportOnly?t('جداول المواصلات','Transport schedules'):t('مركز خدمات السكان','Resident services desk')} description={transportOnly?t('جداول الرحلات والمحطات المنشورة للملاك في التطبيق.','Route and stop information published to owners in the app.'):t('طلبات الملاك الخاصة (مراقبة الغياب، التأجير، المرافق وغيرها) ومحتوى التطبيق المنشور.','Special owner requests (away watch, rental, utilities and more) and published app content.')}/><div className="space-y-5">
 <div className="toolbar">{!transportOnly&&<button className={tab==='cases'?'btn btn-primary':'btn'} onClick={()=>setTab('cases')}>{t('الطلبات','Cases')}</button>}<button className={tab==='content'?'btn btn-primary':'btn'} onClick={()=>setTab('content')}>{t('محتوى التطبيق','App content')}</button><button className="btn" onClick={()=>qc.invalidateQueries({queryKey:['resident-live']})}>{t('تحديث','Refresh')}</button></div>
 {error&&<p role="alert" className="text-bad">{error}</p>}{success&&<p role="status" className="text-ok">{success}</p>}
 {tab==='cases'?<section className="panel p-5 space-y-4">
 <label>{t('الحالة','Status')} <select className="select w-auto" value={filter} onChange={e=>setFilter(e.target.value)}><option value="ALL">{t('الكل','All')}</option>{Object.keys(states).filter(s=>s!=='CHECK').map(s=><option key={s} value={s}>{status(s)}</option>)}</select></label>
 {cases.isLoading?<p>{t('جاري التحميل','Loading')}</p>:cases.isError?<p role="alert">{t('تعذر تحميل الطلبات','Cannot load cases')}</p>:(cases.data||[]).filter(c=>filter==='ALL'||c.status===filter).length===0?<p>{t('لا توجد طلبات','No cases')}</p>: (cases.data||[]).filter(c=>filter==='ALL'||c.status===filter).map(c=><article className="rounded-lg border border-line p-4 space-y-2" key={c.id}>
 <div className="flex flex-wrap justify-between gap-2"><strong>{name(c.kind)} · {c.owner.fullName}</strong><span>{status(c.status)}</span></div>
 <p className="text-sm text-muted">{formatDateTime(c.createdAt,locale)} {c.unit&&`· ${c.unit.block||''} ${c.unit.building||''} ${c.unit.number}`} {c.content&&`· ${c.content.title}`}</p><p className="whitespace-pre-wrap break-words">{c.details}</p>
 {c.startsAt&&c.endsAt&&<p>{formatDateTime(c.startsAt,locale)} — {formatDateTime(c.endsAt,locale)}</p>}
 <details><summary>{t('سجل التحديثات','History')}</summary>{c.events.map(e=><div className="border-b py-2 text-sm" key={e.id}>{status(e.action)} · {e.actorRole} · {formatDateTime(e.createdAt,locale)}<p className="whitespace-pre-wrap">{e.note}</p></div>)}</details>
 {['OPEN','APPROVED'].includes(c.status)&&<>{c.kind==='AWAY_WATCH'&&c.status==='OPEN'&&<label className="block">{t('إسناد لفرد الأمن','Assigned security officer')}<select className="input" value={assignees[c.id]||''} onChange={e=>setAssignees(old=>({...old,[c.id]:e.target.value}))}><option value="">{t('اختر فرد الأمن','Select officer')}</option>{staff.data?.map(u=><option key={u.userId} value={u.userId}>{u.fullName}</option>)}</select></label>}<label className="block">{t('ملاحظة الرد','Response note')}<textarea className="input" value={notes[c.id]||''} maxLength={1000} rows={2} onChange={e=>setNotes(n=>({...n,[c.id]:e.target.value}))}/></label><div className="flex flex-wrap gap-2">{(c.status==='OPEN'?['APPROVED','REJECTED','CANCELLED']:['COMPLETED','CANCELLED']).map(s=><button key={s} className="btn" disabled={busy||(notes[c.id]||'').trim().length<3||(s==='APPROVED'&&c.kind==='AWAY_WATCH'&&!assignees[c.id])} onClick={()=>void run(async()=>{await api.patch('/resident-live/admin/cases/'+c.id,{status:s,note:notes[c.id].trim(),assignedSecurityUserId:assignees[c.id]||undefined});setNotes(n=>({...n,[c.id]:''}));})}>{status(s)}</button>)}</div></>}
 </article>)}
 </section>:<><form className="panel p-5 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{await api.post('/resident-live/admin/content',{kind,title:title.trim(),description:description.trim(),published});setTitle('');setDescription('');});}}>
 <h2 className="font-semibold">{transportOnly?t('نشر جدول الرحلات والمحطات','Publish route and stop information'):t('إضافة محتوى للسكان','Publish resident content')}</h2>{transportOnly&&<p className="text-sm text-muted">{t('نشر جدول المواصلات فقط. لا يشمل حجز المقاعد أو متابعة المركبات.','Schedule publishing only. Seat booking and fleet tracking are not enabled.')}</p>}
 <label className="block">{t('القسم','Category')}<select className="input" value={kind} onChange={e=>setKind(e.target.value)}>{(transportOnly?["TRANSPORTATION"]:contentKinds).map(k=><option key={k} value={k}>{name(k)}</option>)}</select></label>
 <label className="block">{t('العنوان','Title')}<input required className="input" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label className="block">{t('التفاصيل','Details')}<textarea required rows={4} className="input" maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/>{t('نشر فورًا','Publish now')}</label>
 <button type="submit" className="btn btn-primary" disabled={busy||!title.trim()||!description.trim()}>{t('حفظ','Save')}</button>
 </form><section className="panel p-5 space-y-3">{content.isLoading?<p>{t('جاري التحميل','Loading')}</p>:content.isError?<p role="alert">{t('تعذر تحميل المحتوى','Cannot load content')}</p>:!content.data?.length?<p>{t('لا يوجد محتوى','No content')}</p>:content.data.filter(c=>!transportOnly||c.kind==="TRANSPORTATION").map(c=><article key={c.id} className="rounded-lg border border-line p-3 space-y-2"><strong>{name(c.kind)} · {c.title}</strong><p className="whitespace-pre-wrap">{c.description}</p><p>{c.published?t('منشور','Published'):t('غير منشور','Unpublished')}</p><button disabled={busy} className="btn" onClick={()=>void run(()=>api.patch('/resident-live/admin/content/'+c.id,{published:!c.published}))}>{c.published?t('إلغاء النشر','Unpublish'):t('نشر','Publish')}</button></article>)}</section></>}
 </div></>;
}
