import { createFileRoute, notFound } from "@tanstack/react-router";
import { EventPageView } from "@/components/EventPageView";
import { PublicHeader } from "@/components/PublicHeader";
import { getPublicEvent } from "@/lib/cergema.functions";
import summitHero from "@/assets/summit-hero.webp.asset.json";

export const Route=createFileRoute("/events/$slug")({pendingMs:150,pendingComponent:EventPending,loader:async({params})=>{const event=await getPublicEvent({data:{slug:params.slug}});if(!event)throw notFound();return event;},head:({loaderData})=>({meta:[{title:`${loaderData?.title ?? "Event"} — Utsara`},{name:"description",content:loaderData?.description.en ?? "Event registration and information"},{property:"og:title",content:`${loaderData?.title ?? "Event"} — Utsara`},{property:"og:description",content:loaderData?.description.en ?? "Event registration and information"},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"},...((loaderData?.heroImageUrl??summitHero.url).startsWith("https://")?[{property:"og:image",content:loaderData?.heroImageUrl??summitHero.url},{name:"twitter:image",content:loaderData?.heroImageUrl??summitHero.url}]:[])]}),component:EventPage});
function EventPage(){const event=Route.useLoaderData();return <EventPageView event={event}/>;}
/** The shape of an event page, shown as soon as an event is clicked. */
function EventPending(){const block="animate-pulse rounded-2xl border bg-card motion-reduce:animate-none";return <div role="status" aria-label="Loading event" className="min-h-screen bg-background pb-20"><PublicHeader/><div className="px-2"><div className="h-[26rem] rounded-3xl bg-night"/></div><div className="mx-auto mt-8 grid max-w-7xl gap-6 px-4 md:px-8 lg:grid-cols-[1fr_22rem]"><div className={`h-96 ${block}`}/><div className={`h-72 ${block}`}/></div></div>;}
