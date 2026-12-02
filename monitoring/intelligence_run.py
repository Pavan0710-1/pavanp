"""Optional stage of the existing fixed-destination Care workflow."""
import os
from http.client import HTTPException
from .care import rpc
from .intelligence import audit
def main():
    secret=os.environ['CARE_RUNNER_TOKEN']
    allowed={s.strip().lower() for s in os.environ['CARE_HOSTS'].replace(',',' ').split()}
    for job in rpc('intelligence_claim',{'secret':secret}):
        report=None
        try:
            page=audit(job['url'],allowed=allowed)
            report=dict(schema=1,url=job['url'],at=page['at'],source='Care schedule',device='HTML',page=page,lab=None,errors={})
        except (ValueError,OSError,HTTPException): pass
        rpc('intelligence_finish',dict(secret=secret,site=job['site'],receipt=job['receipt'],report=report))
if __name__=='__main__':main()
