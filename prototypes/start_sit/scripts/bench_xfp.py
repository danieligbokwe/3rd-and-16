import pandas as pd, numpy as np, json, glob, lightgbm as lgb
from scipy.stats import spearmanr
ids=pd.read_csv('/tmp/nfl/sleeper/ids.csv',low_memory=False)
# ESPN weekly projections
E=json.load(open('/tmp/nfl/sleeper/espn.json'))['players']; er=[]
for p in E:
    pl=p['player']
    for s in pl.get('stats',[]):
        if s['statSourceId']==1 and s['statSplitTypeId']==1:
            er.append((str(pl['id']),s['seasonId'],s['scoringPeriodId'],s.get('appliedTotal',np.nan)))
E=pd.DataFrame(er,columns=['espn_id','season','week','espn_proj'])
m=ids[['espn_id','gsis_id']].dropna(); m['espn_id']=m.espn_id.astype(float).astype(int).astype(str)
E=E.merge(m,on='espn_id').rename(columns={'gsis_id':'player_id'})
# Sleeper (Rotowire) projections
sr=[]
for f in glob.glob('/tmp/nfl/sleeper/p_*.json'):
    for r in json.load(open(f)):
        if r['stats'].get('pts_ppr') is not None: sr.append((r['player_id'],int(r['season']),r['week'],r['stats']['pts_ppr']))
Sl=pd.DataFrame(sr,columns=['sleeper_id','season','week','sleeper_proj'])
m2=ids[['sleeper_id','gsis_id']].dropna(); m2['sleeper_id']=m2.sleeper_id.astype(float).astype(int).astype(str)
Sl=Sl.merge(m2,on='sleeper_id').rename(columns={'gsis_id':'player_id'})
S=pd.read_parquet('/tmp/nfl/feat.parquet')
EP=pd.concat([pd.read_parquet(f'/tmp/nfl/data/ep_{y}.parquet') for y in range(2018,2027)])
EP=EP[['season','week','player_id','total_fantasy_points_exp']].rename(columns={'total_fantasy_points_exp':'xfp'})
EP['week']=EP.week.astype(int); EP['season']=EP.season.astype(int)
S=S.merge(EP.drop_duplicates(['season','week','player_id']),on=['season','week','player_id'],how='left')
S=S.sort_values(['player_id','season','week']); g=S.groupby(['player_id','season'])
S['xfp_l3']=g.xfp.transform(lambda x:x.shift(1).rolling(3,min_periods=1).mean()); S['xfp_std']=g.xfp.transform(lambda x:x.shift(1).expanding().mean())
S=S[(S.games_prior>=2)&(S.ppr_std>=6)].copy()

S['pos_code']=S.position.map({'QB':0,'RB':1,'WR':2,'TE':3})
F=['pos_code','ppr_l3','ppr_std','targets_l3','targets_std','carries_l3','carries_std','opps_l3','opps_std','target_share_l3','target_share_std','wopr_l3','attempts_l3','passing_yards_std','receiving_air_yards_l3','ppr_prev_season','games_prior','def_allowed','implied_total','home','total_line','spread','week','xfp_l3','xfp_std']
prm=dict(learning_rate=0.02,num_leaves=15,min_child_samples=50,subsample=0.8,subsample_freq=1,colsample_bytree=0.8,objective='l1',verbose=-1)
out=[]
for yr in [2025,2026]:
    tr=S[S.season<yr]; te=S[S.season==yr].copy()
    mdl=lgb.LGBMRegressor(n_estimators=265,**prm).fit(tr[F],tr.ppr); te['model']=mdl.predict(te[F])
    te=te.merge(E[['player_id','season','week','espn_proj']],on=['player_id','season','week'],how='left').merge(Sl[['player_id','season','week','sleeper_proj']].drop_duplicates(['player_id','season','week']),on=['player_id','season','week'],how='left')
    print(yr,'rows',len(te),'espn match',te.espn_proj.notna().mean().round(3),'sleeper match',te.sleeper_proj.notna().mean().round(3))
    c=te.dropna(subset=['espn_proj','sleeper_proj']); c=c[(c.espn_proj>0)&(c.sleeper_proj>0)].copy()
    c['blend']=(c.model+c.espn_proj)/2
    for k in ['ppr_l3','ppr_std','model','espn_proj','sleeper_proj','blend']:
        p=c[k]; mae=np.mean(np.abs(p-c.ppr)); hit=tot=0; rho=[]
        for _,g in c.groupby(['week','position']):
            a=g.ppr.values;b=g[k].values;i,j=np.triu_indices(len(a),1);ok=a[i]!=a[j]
            hit+=(np.sign(a[i]-a[j])==np.sign(b[i]-b[j]))[ok].sum();tot+=ok.sum(); rho.append(spearmanr(a,b).statistic)
        out.append((yr,len(c),k,round(mae,2),round(100*hit/tot,1),round(np.nanmean(rho),3)))
    c.to_csv(f'/tmp/nfl/compare_xfp_{yr}.csv',index=False)
R=pd.DataFrame(out,columns=['season','n','projection','MAE','pairwise_acc','spearman']); print(R.to_string()); R.to_csv('/tmp/nfl/bench_results_xfp.csv',index=False)
