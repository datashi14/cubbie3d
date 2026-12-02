import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import github_board as board


class BoardTest(unittest.TestCase):
    def test_resumable_setup_preserves_existing_column(self):
        project = {"title":board.TITLE, "id":"P123", "number":3, "url":"https://github.com/users/demo/projects/3","closed":False}
        projects, views, repos, items, writes = [], [], [], {}, []
        def gh(*args, as_json=True):
            first, second = args[:2]
            if first == 'issue':
                return {'url':'https://github.com/demo/repo/issues/'+args[2], 'state':'CLOSED' if args[2]=='1' else 'OPEN'}
            if first == 'api':
                if second == 'graphql':
                    return {'data':{'node':{'repositories':{'nodes':repos},'views':{'nodes':views}}}}
                if second == 'users/demo':
                    return {'id':42,'type':'User'}
                self.assertIn('users/42/projectsV2/3/views',args)
                views.append({'name':'Development board','layout':'BOARD_LAYOUT'})
                writes.append('view')
                return {}
            self.assertEqual(first,'project')
            if second == 'list':
                return {'projects':projects,'totalCount':len(projects)}
            if second == 'create':
                projects.append(project)
                writes.append('create')
                return project
            if second == 'link':
                repos.append({'nameWithOwner':'demo/repo'})
                writes.append('link')
                return ''
            if second == 'item-list':
                return {'items':list(items.values()),'totalCount':len(items)}
            if second == 'field-list':
                fields=[{'id':'status','name':'Status','options':[{'id':'todo','name':'Todo'},{'id':'done','name':'Done'}]}]
                return {'fields':fields,'totalCount':1}
            if second == 'item-add':
                url=args[args.index('--url')+1]
                self.assertNotIn(url,items)
                items[url]={'id':url,'content':{'url':url}}
                writes.append('add')
                return items[url]
            if second == 'item-edit':
                item=items[args[args.index('--id')+1]]
                item['status']=args[args.index('--single-select-option-id')+1]
                writes.append('status')
                return ''
            self.fail(args)
        with patch.object(board,'gh',gh):
            self.assertEqual(board.reconcile('demo/repo',board.TITLE,[1,2]),project["url"])
            self.assertEqual([i["status"] for i in items.values()],["done","todo"])
            self.assertIn("view",writes)
            writes.clear()
            items['https://github.com/demo/repo/issues/2']['status']='In progress'
            self.assertEqual(board.reconcile('demo/repo',board.TITLE,[1,2]),project["url"])
            self.assertEqual(writes,[])


if __name__ == '__main__':
    unittest.main()
