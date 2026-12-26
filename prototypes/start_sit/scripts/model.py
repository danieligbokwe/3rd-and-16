import pandas as pd, numpy as np, lightgbm as lgb
from sklearn.linear_model import RidgeCV
from scipy.stats import spearmanr
S=pd.read_parquet('/tmp/nfl/feat.parquet')
S=S[(S.games_prior>=2)]
# fantasy-relevant: averaging >=6 ppr so far this season
S=S[S.ppr_std>=6].copy()
S['pos_code']=S.position.map({'QB':0,'RB':1,'WR':2,'TE':3})
F=['pos_code','ppr_l3','ppr_std','targets_l3','targets_std','carries_l3','carries_std','opps_l3','opps_std','target_share_l3','target_share_std','wopr_l3','attempts_l3','passing_yards_std','receiving_air_yards_l3','ppr_prev_season','games_prior','def_allowed','implied_total','home','total_line','spread','week']
tr=S[S.season<=2024]; va=S[S.season==2025]; te=S[S.season==2026]
print('rows train/val/test',len(tr),len(va),len(te))
m=lgb.LGBMRegressor(n_estimators=2000,learning_rate=0.02,num_leaves=15,min_child_samples=50,subsample=0.8,subsample_freq=1,colsample_bytree=0.8,objective='l1' ,verbose=-1)
m.fit(tr[F],tr.ppr,eval_set=[(va[F],va.ppr)],callbacks=[lgb.early_stopping(100,verbose=False)])
print('best iters',m.best_iteration_)
# refit on train+val with same iters for test
m2=lgb.LGBMRegressor(**{**m.get_params(),'n_estimators':m.best_iteration_}); tv=pd.concat([tr,va]); m2.fit(tv[F],tv.ppr)
# ridge
Fr=[f for f in F if f not in ('pos_code',)]
def prep(x): 
    X=x[Fr].copy(); X=X.fillna(tv[Fr].median()); 
    for p in ['QB','RB','WR','TE']: X['is_'+p]=(x.position==p).astype(int)
    return X
r=RidgeCV(alphas=np.logspace(-2,3,20)).fit(prep(tv),tv.ppr)
def evaluate(df,name):
    out=[]
    preds={'Naive: last-3-week avg':df.ppr_l3,'Naive: season avg':df.ppr_std,'Ridge regression':pd.Series(r.predict(prep(df)),index=df.index),'Gradient boosting (LightGBM)':pd.Series(m2.predict(df[F]),index=df.index)}
    for k,p in preds.items():
        mae=np.mean(np.abs(p-df.ppr))
        # pairwise start/sit: same week, same position, all pairs where actual differs by >=0? use all pairs
        acc=[];rho=[]
        for (w,pos),gg in df.assign(p=p).groupby(['week','position']):
            a=gg.ppr.values; b=gg.p.values
            i,j=np.triu_indices(len(a),1); ok=a[i]!=a[j]
            acc.append(((np.sign(a[i]-a[j])==np.sign(b[i]-b[j]))[ok]).sum()); acc.append(-ok.sum())
            if len(a)>5: rho.append(spearmanr(a,b).statistic)
        acc=np.array(acc); pa=acc[::2].sum()/-acc[1::2].sum()
        out.append((name,k,round(mae,2),round(pa*100,1),round(np.nanmean(rho),3)))
    return out
res=evaluate(va.assign(),'2025 (val)')+evaluate(te,'2026 wk1-15 (test)')
R=pd.DataFrame(res,columns=['season','model','MAE','start/sit pairwise acc %','Spearman']); print(R.to_string())
# by position for test
for pos in ['QB','RB','WR','TE']:
    t=te[te.position==pos]; print(pos,len(t),'MAE naive',round(np.mean(np.abs(t.ppr_l3-t.ppr)),2),'MAE lgb',round(np.mean(np.abs(m2.predict(t[F])-t.ppr)),2))
imp=pd.Series(m2.booster_.feature_importance('gain'),index=F).sort_values(ascending=False); print((imp/imp.sum()).round(3).head(10))
te.assign(pred=m2.predict(te[F]))[['season','week','player_display_name','position','team','opponent_team','ppr_l3','implied_total','pred','ppr']].to_csv('/tmp/nfl/test_preds_2026.csv',index=False)
R.to_csv('/tmp/nfl/results.csv',index=False)
