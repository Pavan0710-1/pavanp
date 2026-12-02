"""Regenerate static industry guides with python3 industries/build.py."""
from pathlib import Path
from html import escape
from urllib.parse import quote

root = Path(__file__).resolve().parent
# Name, visitor decision, recommended design, discovery question, concept evidence.
guides = [
 ('trades','Trades','Can you help at my address?','Put the service area beside the services list. On a phone, give urgent jobs a call option and planned jobs a short quote form.','Which jobs should someone call about, and which need a written estimate?','AquaFlow Plumbing','/#/work/aquaflow','/assets/studies/plumbing-desktop.webp'),
 ('landscaping','Landscaping','Can I picture this work in my garden?','Group finished projects by site conditions and type of work. Pair each gallery with its scope so a visitor can describe a comparable project.','Which projects show the difference between installation work and ongoing garden care?','VERDANT Landscaping','/#/work/verdant','/assets/studies/landscaping-desktop.webp'),
 ('automotive','Automotive','Which service suits my vehicle?','Compare packages by what is included, then ask for vehicle details before quoting. Use workshop photography beside the relevant service.','What changes the estimate between two vehicles asking for the same service?','APEX Auto','/#/work/apex','/assets/studies/apex-desktop.webp'),
 ('restaurants','Restaurants','What can I eat, and can I get a table?','Keep the menu readable on a small screen. Put opening hours, dietary information and the reservation path beside it.','Does a reservation need staff confirmation, or can your current booking system confirm a table?','EMBER Restaurant','/#/work/ember','/assets/studies/ember-desktop.webp'),
 ('real-estate','Real estate','Which property is worth an inspection?','Give each listing a stable address with a gallery, key details and inspection times. Keep enquiries tied to the selected property.','Who updates inspection times and removes listings once a property is leased or sold?','ESTATE Real Estate','/#/work/estate','/assets/studies/estate-desktop.webp'),
 ('fitness','Fitness','Which session should I try first?','Show a readable timetable with class level, location and duration. Give first-time visitors a clear trial or enquiry path.','Which classes accept casual visitors and which require a membership?','FORGE Fitness','https://fitness.pavanp.me/','/studio-admin/previews/forge.webp'),
 ('beauty','Beauty','How do I choose the right treatment?','Explain treatment duration, preparation and aftercare alongside staff availability. Identify services that require a consultation before booking.','Which treatments can be booked directly and which need a conversation first?',None,None,None),
 ('retail','Retail','What makes this product right for me?','Organise the catalogue around how customers choose. Keep variants, availability and fulfilment details near the product action.','Do customers need an online checkout, an in-store pickup request or help choosing a product?','VYRA product concept','https://pavan0710-1.github.io/VYRA/','/assets/studies/vyra-desktop.webp'),
 ('professional-services','Professional services','Are you the right person for my situation?','Explain who each service suits, what an engagement includes and how the first consultation works. Ask only for details needed to arrange that conversation.','What does a prospect need to understand before sharing sensitive business details?',None,None,None)
]
def page(slug,title,description,body):
    folder=root/slug
    folder.mkdir(exist_ok=True)
    url='https://pavanp.me/industries/'+(slug+'/' if slug else '')
    (folder/'index.html').write_text(f'''<!doctype html>
<html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · PAVANP</title><meta name="description" content="{escape(description,quote=True)}">
<link rel="canonical" href="{url}"><link rel="stylesheet" href="/industries/guides.css">
<header><a href="/">PAVANP.</a><nav><a href="/#/services">Services</a> <a href="/industries/">Industries</a></nav></header>
<main>{body}</main></html>''')
links=[]
for slug,name,question,advice,brief,concept,destination,image in guides:
    industry={"trades":"Plumbing and trades","restaurants":"Restaurants and hospitality","retail":"Retail and e-commerce","fitness":"Fitness and wellness","beauty":"Beauty and personal care"}.get(slug,name)
    example=(f'<figure><img src="{image}" alt="{escape(concept)} website preview"><figcaption><a href="{destination}">Explore {escape(concept)} ↗</a> · Demonstration project</figcaption></figure>' if concept else '<p><a href="/#/work">Explore concepts from other industries ↗</a></p>')
    page(slug,name+' website design',advice,f'<p class="industry">{escape(name)} website design</p><h1>{escape(question)}</h1><p>{escape(advice)}</p>{example}<h2>Start your brief</h2><p>{escape(brief)}</p><a class="action" href="/?industry={quote(industry)}#/plan">Build your website brief ↗</a> <a href="/#/contact">Enquire directly</a>')
    links.append(f'<li><a href="/industries/{slug}/">{name}</a><p>{escape(question)}</p></li>')
page('','Website design by industry','Explore website design decisions and concept projects for Australian businesses.','<h1>Website design by industry.</h1><p>Choose your industry to explore a customer decision your website can help with.</p><ul>'+''.join(links)+'</ul>')
