import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
import assistant


class LocalProvider(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def do_POST(self):
        self.server.payload=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.auth=self.headers.get('Authorization')
        self.server.path=self.path
        body=json.dumps({'choices':[{'message':{'tool_calls':[{'function':{'name':'add_part','arguments':'{"name":"Shelf","width":720,"height":300}'}}]}}]}).encode()
        self.send_response(200)
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class AssistantTests(unittest.TestCase):
    def test_quick_commands(self):
        with patch.dict(os.environ,{'CUBBIE_AI_MODEL':''}):
            result=assistant.plan({'prompt':'Add a bookcase 900 × 1800 × 320'})
            self.assertEqual(result['actions'][0]['args']['height'],1800)
            self.assertEqual(assistant.plan({'prompt':'Add 3 shelves 700 x 310'})['actions'][0]['args']['qty'],3)
            self.assertRaises(ValueError,assistant.plan,{'prompt':'unexpected phrase'})

    def test_workshop_language_and_fractional_inches(self):
        self.assertEqual(assistant.command('Build an L-shaped kitchen')[0]['args'], {'layout':'lKitchen'})
        dims = assistant.command('Add a dining table 60 x 29 3/4 x 30 in')[0]['args']
        self.assertEqual((dims['width'],dims['height'],dims['depth']), (1524,755.65,762))
        self.assertEqual(assistant.command('Set kerf to 1/8', 'in')[0]['args']['kerf'],3.175)
        self.assertEqual(assistant.command('Add 3 shelves 24 3/4 x 12 in')[0]['args']['width'],628.65)
        self.assertRaises(ValueError, assistant.command,'Set kerf to 1/0 in')

    def test_tall_drawer_pantry_quick_command(self):
        args = assistant.command('Build a tall kitchen cabinet with 5 pull-out drawers 24 x 84 x 23 in')[0]['args']
        self.assertEqual(args, {'type': 'drawerPantry', 'drawers': 5, 'width': 609.6, 'height': 2133.6, 'depth': 584.2})
        self.assertEqual(assistant.command('Add a tall kitchen cabinet with pull-out draws')[0]['args'], {'type':'drawerPantry'})

    def test_model_wire_protocol(self):
        with HTTPServer(('127.0.0.1',0),LocalProvider) as server:
            thread=threading.Thread(target=server.handle_request);thread.start()
            env={'CUBBIE_AI_MODEL':'test-model','CUBBIE_AI_KEY':'fixture','CUBBIE_AI_BASE_URL':'http://127.0.0.1:'+str(server.server_port)+'/v1'}
            with patch.dict(os.environ,env):
                result=assistant.plan({'prompt':'Add a shelf','context':{'name':'Example'}})
            thread.join(timeout=2)
            self.assertEqual(result['actions'][0]['args']['width'],720)
            self.assertEqual(server.payload['model'],'test-model')
            self.assertEqual(server.auth,'Bearer fixture')
            self.assertEqual(server.path,'/v1/chat/completions')
            self.assertIn('edit_cabinet',[tool['function']['name'] for tool in server.payload['tools']])
