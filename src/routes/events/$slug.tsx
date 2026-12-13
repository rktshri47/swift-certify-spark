import { createFileRoute, notFound } from "@tanstack/react-router";
import { EventPageView } from "@/components/EventPageView";
import { getPublicEvent } from "@/lib/cergema.functions";
import summitHero from "@/assets/summit-hero.webp.asset.json";

export const Route=createFileRoute("/events/$slug")({loader:async({params})=>{const event=await getPublicEvent({data:{slug:params.slug}});if(!event)throw notFound();return event;},head:({loaderData})=>({meta:[{title:`${loaderData?.title ?? "Event"} — CerGeMA`},{name:"description",content:loaderData?.description.en ?? "Event registration and information"},{property:"og:title",content:`${loaderData?.title ?? "Event"} — CerGeMA`},{property:"og:description",content:loaderData?.description.en ?? "Event registration and information"},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"},...((loaderData?.heroImageUrl??summitHero.url).startsWith("https://")?[{property:"og:image",content:loaderData?.heroImageUrl??summitHero.url},{name:"twitter:image",content:loaderData?.heroImageUrl??summitHero.url}]:[])]}),component:EventPage});
function EventPage(){const event=Route.useLoaderData();return <EventPageView event={event}/>;}

