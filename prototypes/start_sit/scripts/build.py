import pandas as pd, numpy as np, sys
d='/tmp/nfl/data/'
S=pd.concat([pd.read_parquet(d+f'sw_{y}.parquet') for y in range(2018,2027)])
S=S[(S.season_type=='REG')&S.position.isin(['QB','RB','WR','TE'])].copy()
g=pd.read_csv(d+'games.csv'); g=g[g.game_type=='REG']
# team-level vegas implied totals
rows=[]
for _,r in g.iterrows():
    if pd.isna(r.total_line): continue
    # spread_line positive = home favored
    home_it=(r.total_line+r.spread_line)/2; away_it=(r.total_line-r.spread_line)/2
    rows.append((r.season,r.week,r.home_team,home_it,1,r.away_team,r.total_line,r.spread_line))
    rows.append((r.season,r.week,r.away_team,away_it,0,r.home_team,r.total_line,-r.spread_line))
V=pd.DataFrame(rows,columns=['season','week','team','implied_total','home','opp','total_line','spread'])
# team abbrev normalisation
fix={'OAK':'LV','SD':'LAC','STL':'LA','LAR':'LA'}
for c in ['team','opp']: V[c]=V[c].replace(fix)
S['team']=S['team'].replace(fix); S['opponent_team']=S['opponent_team'].replace(fix)
S=S.sort_values(['player_id','season','week'])
S['ppr']=S.fantasy_points_ppr
S['opps']=S.targets.fillna(0)+S.carries.fillna(0)
S['rz']=0
grp=S.groupby(['player_id','season'])
def roll(col,w):
    return grp[col].transform(lambda x: x.shift(1).rolling(w,min_periods=1).mean())
for c in ['ppr','targets','carries','opps','target_share','wopr','attempts','passing_yards','receiving_air_yards']:
    S[f'{c}_l3']=roll(c,3); S[f'{c}_std']=grp[c].transform(lambda x: x.shift(1).expanding().mean())
S['games_prior']=grp.cumcount()
# previous-season average as prior
ps=S.groupby(['player_id','season']).ppr.mean().reset_index(); ps['season']+=1; ps.columns=['player_id','season','ppr_prev_season']
S=S.merge(ps,on=['player_id','season'],how='left')
# defense: PPR allowed to position, season-to-date before this week
D=S.groupby(['season','week','opponent_team','position']).ppr.sum().reset_index().sort_values(['season','week'])
D['def_allowed']=D.groupby(['season','opponent_team','position']).ppr.transform(lambda x:x.shift(1).expanding().mean())
S=S.merge(D[['season','week','opponent_team','position','def_allowed']],on=['season','week','opponent_team','position'],how='left')
S=S.merge(V[['season','week','team','implied_total','home','total_line','spread']],on=['season','week','team'],how='left')
S.to_parquet('/tmp/nfl/feat.parquet')
print(S.shape, S.implied_total.isna().mean(), S.def_allowed.isna().mean())
