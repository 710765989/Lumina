export const sortFields=['fileTime','capturedAt','name','size'] as const;
export type MobileSortBy=typeof sortFields[number];
export type MobileOrdering={sortBy:MobileSortBy;sort:'asc'|'desc'};
export const sortLabels:Record<MobileSortBy,string>={fileTime:'按文件时间',capturedAt:'按拍摄时间',name:'按文件名',size:'按文件大小'};
export function readMobileSort():MobileOrdering{
 try{const value=JSON.parse(localStorage.getItem('lumina.mobile.sort')??'null');if(value&&sortFields.includes(value.sortBy)&&['asc','desc'].includes(value.sort))return value;}catch{}
 return {sortBy:'fileTime',sort:'desc'};
}
